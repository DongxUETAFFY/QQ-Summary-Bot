# Fast Reply Architecture Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Reduce group-chat perceived latency and improve delivery reliability by shrinking the synchronous reply path, isolating optional slow work, and preventing scheduler overlap.

**Architecture:** Keep the current split between Cloudflare Worker and the server-side sync-agent, but make the realtime chat path aggressively small: answer statically when possible, keep model replies short, avoid unnecessary web search, and prevent polling overlap. For reports, commit the core summary first and treat web enrichment as optional follow-up work so delivery is not blocked by external search latency.

**Tech Stack:** TypeScript, Cloudflare Workers, D1, Node.js sync-agent, NapCatQQ, Vitest

---

## File Map

- `E:\duihua\worker\src\lib\chat.ts`
  - Realtime chat classification, stateless fast-path rules, web-search gating, prompt shaping.
- `E:\duihua\worker\src\routes\chat.ts`
  - Worker chat endpoint; can be adjusted to keep the synchronous path minimal.
- `E:\duihua\worker\src\lib\volcengine.ts`
  - Realtime model timeout budget and plain-text response constraints.
- `E:\duihua\worker\src\routes\summary-jobs.ts`
  - Summary completion pipeline; move optional enrichment off the critical delivery path.
- `E:\duihua\worker\src\lib\db.ts`
  - Summary/delivery state persistence helpers.
- `E:\duihua\server\src\index.ts`
  - Polling loops for delivery and summary scheduling; add single-flight protection here.
- `E:\duihua\server\src\napcat-event-handler.ts`
  - Event intake; allow command messages to be ingested without delaying chat response.
- `E:\duihua\worker\test\chat-lib.test.ts`
  - Fast-path, short-answer, and web-gating tests.
- `E:\duihua\worker\test\summary-jobs-route.test.ts`
  - Summary completion critical-path behavior tests.
- `E:\duihua\server\test\chat-command-handler.test.ts`
  - Fallback behavior tests.
- `E:\duihua\server\test\summary-runner.test.ts`
  - Scheduler overlap and summary-tick behavior tests.
- `E:\duihua\server\test\napcat-event-handler.test.ts`
  - Intake behavior for command messages and background ingest.

### Task 1: Expand the realtime stateless fast path

**Files:**
- Modify: `E:\duihua\worker\src\lib\chat.ts`
- Test: `E:\duihua\worker\test\chat-lib.test.ts`

- [ ] **Step 1: Add failing tests for more stateless answers**

Add tests covering:
- capability question: "你能做什么"
- model-name question: "你的模型是什么"
- token knowledge question: "access token 是什么"
- generic short concept question that should stay short

Use patterns like:

```ts
test("answers capability questions without model calls", async () => {
  const fetchSpy = vi.fn();
  vi.stubGlobal("fetch", fetchSpy);

  const reply = await generateGroupReply(
    {
      VOLCENGINE_API_KEY: "key",
      VOLCENGINE_MODEL: "deepseek-v4-pro"
    } as never,
    {
      group_id: "1034714395",
      message_id: "cap-1",
      user_id: "42",
      user_name: "Alice",
      prompt: "你能做什么",
      mode: "text"
    },
    []
  );

  expect(reply.length).toBeGreaterThan(0);
  expect(fetchSpy).not.toHaveBeenCalled();
});
```

- [ ] **Step 2: Run the targeted chat tests and verify failure**

Run:

```bash
cd E:\duihua\worker
npm test -- chat-lib.test.ts
```

Expected: at least the newly added stateless tests fail because the current rules do not cover all of them.

- [ ] **Step 3: Extend `buildStatelessGroupReply` and related helpers**

Implement compact fast-path rules in `chat.ts` so common capability/model/token-knowledge questions skip D1 history, Tavily, and model calls.

Constrain replies to one or two short paragraphs. Use direct string returns rather than calling the LLM.

Key implementation shape:

```ts
function buildCapabilityReply(prompt: string): string | null {
  const compact = normalize(prompt);

  if (/* capability intent */) {
    return "我可以回答知识问题、承接最近几轮上下文、总结群聊内容，并在日报里补充未答完的问题。";
  }

  return null;
}
```

```ts
export function buildStatelessGroupReply(env: Env, payload: GroupChatPayload): string | null {
  const refusal = buildSensitiveRefusal(payload.prompt);
  if (refusal) return refusal;

  const explicitConfiguredModelReply = buildExplicitConfiguredModelReply(env, payload.prompt);
  if (explicitConfiguredModelReply) return explicitConfiguredModelReply;

  const configuredModelReply = buildConfiguredModelReply(env, payload.prompt);
  if (configuredModelReply) return configuredModelReply;

  const capabilityReply = buildCapabilityReply(payload.prompt);
  if (capabilityReply) return capabilityReply;

  return null;
}
```

- [ ] **Step 4: Re-run targeted chat tests**

Run:

```bash
cd E:\duihua\worker
npm test -- chat-lib.test.ts
```

Expected: the newly added stateless tests now pass.

- [ ] **Step 5: Commit**

```bash
git add E:\duihua\worker\src\lib\chat.ts E:\duihua\worker\test\chat-lib.test.ts
git commit -m "feat: expand stateless chat fast path"
```

### Task 2: Make realtime model answers shorter and more latency-oriented

**Files:**
- Modify: `E:\duihua\worker\src\lib\chat.ts`
- Modify: `E:\duihua\worker\src\lib\volcengine.ts`
- Test: `E:\duihua\worker\test\chat-lib.test.ts`
- Test: `E:\duihua\worker\test\volcengine.test.ts`

- [ ] **Step 1: Add failing tests for short-answer bias and timeout config**

Add tests that verify:
- plain-text requests use a smaller `max_tokens`
- the prompt includes a short-answer bias for group chat

Example assertion shape:

```ts
expect(modelPrompt).toContain("Prefer a short answer first");
expect(requestBody.max_tokens).toBe(<= 400);
```

- [ ] **Step 2: Run targeted tests and verify failure**

Run:

```bash
cd E:\duihua\worker
npm test -- chat-lib.test.ts volcengine.test.ts
```

Expected: failure because current prompt and max token budget are still tuned for longer responses.

- [ ] **Step 3: Tighten prompt and model request budget**

In `chat.ts`, add a top-level group-chat rule like:

```ts
"Prefer a short answer first. For ordinary group-chat questions, answer in 1-3 sentences unless the user explicitly asks for detail."
```

In `volcengine.ts`, reduce realtime max tokens and optionally tighten timeout conservatively.

Implementation target:

```ts
const PLAIN_TEXT_TIMEOUT_MS = 12_000;
const PLAIN_TEXT_MAX_TOKENS = 320;
```

Keep structured summary requests unchanged.

- [ ] **Step 4: Re-run the targeted tests**

Run:

```bash
cd E:\duihua\worker
npm test -- chat-lib.test.ts volcengine.test.ts
```

Expected: short-answer and request-budget tests pass.

- [ ] **Step 5: Commit**

```bash
git add E:\duihua\worker\src\lib\chat.ts E:\duihua\worker\src\lib\volcengine.ts E:\duihua\worker\test\chat-lib.test.ts E:\duihua\worker\test\volcengine.test.ts
git commit -m "perf: bias realtime chat toward short fast answers"
```

### Task 3: Narrow web-search usage in realtime chat

**Files:**
- Modify: `E:\duihua\worker\src\lib\chat.ts`
- Test: `E:\duihua\worker\test\chat-lib.test.ts`

- [ ] **Step 1: Add failing tests for stricter web gating**

Add tests for:
- `什么是 RAG` should **not** use Tavily
- `今天 DeepSeek 有什么新发布` **should** use Tavily
- `Cloudflare D1 官网链接` **should** use Tavily

Use assertions like:

```ts
expect(shouldUseWebForGroupChat("什么是 RAG")).toBe(false);
expect(shouldUseWebForGroupChat("今天 DeepSeek 有什么新发布")).toBe(true);
```

- [ ] **Step 2: Run targeted chat tests and verify failure**

Run:

```bash
cd E:\duihua\worker
npm test -- chat-lib.test.ts
```

Expected: at least one new gating assertion fails under the current heuristics.

- [ ] **Step 3: Tighten `shouldUseWebForGroupChat`**

Refine gating to require stronger evidence of:
- freshness
- external factual lookup
- official/price/release/news intent

Implementation direction:

```ts
const freshnessSignals = ["最新", "今天", "刚刚", "news", "release", "announcement"];
const lookupSignals = ["官网", "文档", "价格", "链接", "版本", "发布", "下载"];

if (containsAny(prompt, explicitSearchSignals)) return true;
return containsAny(prompt, freshnessSignals) && containsAny(prompt, lookupSignals);
```

Avoid broad triggers for timeless concept questions.

- [ ] **Step 4: Re-run targeted tests**

Run:

```bash
cd E:\duihua\worker
npm test -- chat-lib.test.ts
```

Expected: the new gating behavior passes.

- [ ] **Step 5: Commit**

```bash
git add E:\duihua\worker\src\lib\chat.ts E:\duihua\worker\test\chat-lib.test.ts
git commit -m "perf: narrow realtime web search triggers"
```

### Task 4: Add single-flight protection for delivery and summary polling

**Files:**
- Modify: `E:\duihua\server\src\index.ts`
- Test: `E:\duihua\server\test\summary-runner.test.ts`
- Test: `E:\duihua\server\test\cloudflare-client.test.ts`

- [ ] **Step 1: Add failing tests for overlapping scheduler suppression**

Add tests that simulate a long-running cycle and assert that a second tick is skipped rather than started.

A good extraction target is a helper like:

```ts
export function createSingleFlightRunner(task: () => Promise<void>) {
  let running = false;
  return async () => {
    if (running) return false;
    running = true;
    try {
      await task();
      return true;
    } finally {
      running = false;
    }
  };
}
```

- [ ] **Step 2: Run targeted server tests and verify failure**

Run:

```bash
cd E:\duihua\server
npm test -- summary-runner.test.ts cloudflare-client.test.ts
```

Expected: the new overlap-prevention tests fail because no single-flight helper exists yet.

- [ ] **Step 3: Implement single-flight wrappers in `server/src/index.ts`**

Refactor the repeated `setInterval` callbacks to use guarded runners.

Implementation shape:

```ts
function createSingleFlightRunner(label: string, task: () => Promise<void>) {
  let running = false;
  return async () => {
    if (running) {
      console.warn(`${label} skipped: previous run still active`);
      return;
    }

    running = true;
    try {
      await task();
    } catch (error) {
      console.error(`${label} failed`, error);
    } finally {
      running = false;
    }
  };
}
```

Use it for:
- delivery cycle
- summary schedule tick

- [ ] **Step 4: Re-run targeted server tests**

Run:

```bash
cd E:\duihua\server
npm test -- summary-runner.test.ts cloudflare-client.test.ts
```

Expected: overlap tests pass.

- [ ] **Step 5: Commit**

```bash
git add E:\duihua\server\src\index.ts E:\duihua\server\test\summary-runner.test.ts E:\duihua\server\test\cloudflare-client.test.ts
git commit -m "fix: prevent overlapping polling cycles"
```

### Task 5: Remove web enrichment from the blocking summary completion path

**Files:**
- Modify: `E:\duihua\worker\src\routes\summary-jobs.ts`
- Modify: `E:\duihua\worker\test\summary-jobs-route.test.ts`

- [ ] **Step 1: Add failing tests for “deliver core summary even if enrichment fails”**

Add a route test where:
- `generateWebEnrichment` throws
- `saveSummaryResult` still happens
- `createDeliveryTask` still happens
- response is still `{ ok: true }`

Example shape:

```ts
expect(saveSummaryResultSpy).toHaveBeenCalledOnce();
expect(createDeliveryTaskSpy).toHaveBeenCalledOnce();
expect(response.status).toBe(200);
```

- [ ] **Step 2: Run targeted Worker tests and verify failure**

Run:

```bash
cd E:\duihua\worker
npm test -- summary-jobs-route.test.ts
```

Expected: failure because enrichment is currently awaited before persistence and delivery-task creation.

- [ ] **Step 3: Restructure `handleCompleteSummaryJob`**

Persist and queue delivery using the provided summary first; treat enrichment as best-effort.

Implementation direction:

```ts
let enrichedSummary = payload.summary;

try {
  const webEnrichment = await generateWebEnrichment(env, payload.summary);
  if (webEnrichment) {
    enrichedSummary = { ...payload.summary, webEnrichment };
  }
} catch (error) {
  console.warn("summary web enrichment failed", String(error));
}

await saveSummaryResult(env.DB, payload.summary_job_id, enrichedSummary, reportHtml);
await createDeliveryTask(...);
```

Important: if `reportHtml` currently depends on enrichment, build it from the best available summary, but do not fail the request merely because enrichment is missing.

- [ ] **Step 4: Re-run targeted Worker tests**

Run:

```bash
cd E:\duihua\worker
npm test -- summary-jobs-route.test.ts
```

Expected: summary completion succeeds even when enrichment is unavailable.

- [ ] **Step 5: Commit**

```bash
git add E:\duihua\worker\src\routes\summary-jobs.ts E:\duihua\worker\test\summary-jobs-route.test.ts
git commit -m "perf: decouple summary delivery from web enrichment"
```

### Task 6: Ingest command-triggering group messages without slowing chat responses

**Files:**
- Modify: `E:\duihua\server\src\napcat-event-handler.ts`
- Test: `E:\duihua\server\test\napcat-event-handler.test.ts`

- [ ] **Step 1: Add failing tests for command-message ingestion**

Add tests covering:
- `/testseed ...` should both:
  - trigger chat command handling
  - enqueue background ingest
- `@bot ...` should both:
  - trigger chat command handling
  - enqueue background ingest

Expected test style:

```ts
expect(cloudflareClient.ingestMessage).toHaveBeenCalledOnce();
expect(cloudflareClient.getGroupReply).not.toHaveBeenCalled();
```

or if mocking the chat-command helper directly:

```ts
expect(handleGroupChatCommandSpy).toHaveBeenCalledOnce();
expect(cloudflareClient.ingestMessage).toHaveBeenCalledOnce();
```

- [ ] **Step 2: Run targeted server tests and verify failure**

Run:

```bash
cd E:\duihua\server
npm test -- napcat-event-handler.test.ts
```

Expected: the new tests fail because current code skips ingest when `commandPayload` exists.

- [ ] **Step 3: Remove the `!commandPayload` guard from async ingestion**

Refactor:

```ts
if (ingestPayload) {
  void deps.cloudflareClient.ingestMessage(ingestPayload).catch((error) => {
    logBackgroundFailure("message ingest failed", error, {
      groupId: ingestPayload.group_id,
      messageId: ingestPayload.message_id,
      userId: ingestPayload.user_id
    });
  });
}
```

Keep chat reply dispatch asynchronous exactly as it is now so the webhook can still return quickly.

- [ ] **Step 4: Re-run targeted server tests**

Run:

```bash
cd E:\duihua\server
npm test -- napcat-event-handler.test.ts
```

Expected: command-triggering messages are now also ingested.

- [ ] **Step 5: Commit**

```bash
git add E:\duihua\server\src\napcat-event-handler.ts E:\duihua\server\test\napcat-event-handler.test.ts
git commit -m "feat: ingest command messages for report coverage"
```

### Task 7: Full verification and deployment

**Files:**
- Modify: `E:\duihua\docs\superpowers\specs\2026-04-24-qq-learning-bot-operations.md`
- Modify: `E:\duihua\docs\superpowers\specs\2026-04-24-qq-learning-bot-handoff.md`

- [ ] **Step 1: Run all Worker verification**

Run:

```bash
cd E:\duihua\worker
npm test
npm run typecheck
```

Expected: all Worker tests pass and typecheck succeeds.

- [ ] **Step 2: Run all server verification**

Run:

```bash
cd E:\duihua\server
npm test
npm run typecheck
npm run build
```

Expected: all server tests pass, typecheck succeeds, and build completes.

- [ ] **Step 3: Update operational docs**

Document:
- realtime chat is now short-answer-first
- web search is intentionally stricter
- summary enrichment is best-effort
- delivery and summary loops are single-flight
- command messages are ingested for report completeness

- [ ] **Step 4: Deploy Worker**

Run:

```bash
cd E:\duihua\worker
npm run deploy
```

Expected: successful Worker deployment with a new version ID.

- [ ] **Step 5: Deploy server sync-agent**

Run the established packaging/deployment flow for this repo, rebuilding only `sync-agent` and not restarting NapCat unless required:

```bash
cd E:\duihua\server
npm run build
```

Then follow the existing project deployment flow to update the server-side `sync-agent` container.

- [ ] **Step 6: Smoke-test the full story**

Verify:
- `/testseed 什么是 RAG` returns quickly
- a freshness question can still trigger web-enhanced answering
- a summary job can complete and create a delivery task even if enrichment is unavailable

- [ ] **Step 7: Commit**

```bash
git add E:\duihua\docs\superpowers\specs\2026-04-24-qq-learning-bot-operations.md E:\duihua\docs\superpowers\specs\2026-04-24-qq-learning-bot-handoff.md
git commit -m "docs: record fast-reply architecture changes"
```

## Self-Review

- **Spec coverage:** This plan covers the three previously agreed priorities:
  - faster realtime first reply
  - summary delivery no longer blocked by optional enrichment
  - polling overlap prevention
  - plus the follow-up data-ingest gap for command messages
- **Placeholder scan:** No TBD/TODO markers; every task includes files, test commands, and implementation shape.
- **Type consistency:** All referenced functions and files exist in the current codebase; proposed helper names are localized to their tasks and do not depend on undefined APIs.

Plan complete and saved to `E:\duihua\docs\superpowers\plans\2026-05-04-fast-reply-architecture.md`. Two execution options:

1. Subagent-Driven (recommended) - I dispatch a fresh subagent per task, review between tasks, fast iteration

2. Inline Execution - Execute tasks in this session using executing-plans, batch execution with checkpoints

Which approach?
