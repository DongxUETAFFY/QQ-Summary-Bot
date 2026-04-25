# Priority Member Summary Design

## Purpose

Add configurable priority members to the QQ learning digest pipeline.

The daily summary should give higher weight to knowledge-related messages from these QQ users:

- `879600610`
- `783208746`
- `280166146`

For these members, the report should do more than mention their messages. It should restate the useful point, generalize it into a reusable concept or method, and feed the generalized topics into the existing web-enrichment step so the PDF can include external references.

This feature must not affect real-time group chat replies.

## Current System

The current digest pipeline is split across two services:

- `sync-agent` in `server/` polls pending summary jobs, receives source messages from the Worker, builds the model prompt, and calls Volcengine for long summary generation.
- `worker/` stores raw messages and summary jobs in D1, completes summary jobs, builds HTML/PDF, creates delivery tasks, and runs Tavily-based web enrichment.

The existing summary output already includes:

- learning overview
- top takeaways
- core themes
- deepening
- open questions
- supplemental answers
- proposal suggestions
- term explanations
- optional web enrichment

The new priority-member feature should extend this shape instead of creating a separate reporting pipeline.

## Configuration

Use an environment variable on the `server` side:

```env
PRIORITY_MEMBER_IDS=879600610,783208746,280166146
```

Parsing rules:

- Split by comma.
- Trim whitespace.
- Ignore empty entries.
- Store as a `Set<string>` in `ServerConfig`.

The Worker does not need this environment variable because priority detection happens during server-side summary generation.

## Data Flow

1. NapCat group messages are ingested into Worker D1 as before.
2. A summary job is prepared through `POST /api/internal/summary-jobs/prepare`.
3. Worker returns messages for the summary window.
4. Each returned message must include `sender_id` in addition to `sender_name`, `content_text`, and `sent_at`.
5. Server checks whether `sender_id` is in `priorityMemberIds`.
6. Server compacts messages as before, but preserves priority metadata.
7. Server prompt marks priority-member knowledge signals explicitly.
8. Volcengine returns the normal summary JSON plus a new `priorityMemberInsights` array.
9. Worker receives the completed summary.
10. Worker web enrichment includes topics from `priorityMemberInsights`.
11. Worker renders the digest and PDF with the new priority-member section.

## Types

Extend `SummaryMessage` in both Worker and Server types:

```ts
interface SummaryMessage {
  sender_id: string;
  sender_name: string;
  content_text: string;
  sent_at: string;
}
```

Add this output type to both services:

```ts
interface PriorityMemberInsight {
  memberId: string;
  memberName: string;
  originalSignal: string;
  restatement: string;
  generalization: string;
  extensionQuestions: string[];
}
```

Extend `SummaryResult`:

```ts
priorityMemberInsights: PriorityMemberInsight[];
```

Default empty summaries should set `priorityMemberInsights: []`.

## Prompt Behavior

The summary prompt should add a focused instruction block:

- Treat messages from priority members as higher-signal only when they contain learning, engineering, product, workflow, architecture, AI, tooling, research, or methodology content.
- Do not amplify pure small talk from priority members.
- For priority-member knowledge signals, produce `priorityMemberInsights`.
- Each insight should restate the useful point in clear Chinese, generalize it into a broader concept or method, and propose follow-up questions.
- Keep the normal report balanced: non-priority members can still appear when they contribute useful content.

The transcript format should mark priority messages clearly, for example:

```text
[2026-04-26T10:00:00+08:00] Alice (priority): SDD 和 TDD 可以配合 agent 工作流...
```

Non-priority messages should keep the existing format.

## Web Enrichment

Reuse the existing Tavily path in `worker/src/lib/web-enrichment.ts`.

Topic extraction should include:

- `priorityMemberInsights[].generalization`
- `priorityMemberInsights[].originalSignal`
- `priorityMemberInsights[].extensionQuestions`

The existing ranking and domain filtering rules stay in place.

If `TAVILY_API_KEY` is absent, the priority-member summary still works; only external enrichment is skipped, matching current behavior.

## Report Output

The PDF/report HTML should include a new section after the top-level learning overview or after core themes:

Title:

```text
重点成员洞察
```

Each item should show:

- member name
- original signal
- restatement
- generalization
- follow-up questions

The short private-chat digest should mention that priority-member insights are included in the PDF. It does not need to include every insight inline.

## Error Handling

- If `PRIORITY_MEMBER_IDS` is empty or unset, behavior falls back to the current summary pipeline with `priorityMemberInsights: []`.
- If priority members have no knowledge-related messages in the window, the field should be an empty array.
- If the model omits `priorityMemberInsights`, normalize it to `[]` instead of failing the whole job.
- If web enrichment fails, keep the current behavior: warn and continue without enrichment.

## Testing

Server tests:

- Config parses `PRIORITY_MEMBER_IDS`.
- Worker-prepared messages with priority `sender_id` are marked in the summary prompt.
- Non-priority messages keep normal transcript formatting.
- Empty or missing priority config does not mark any member.
- Parsed summary output normalizes missing `priorityMemberInsights` to `[]`.

Worker tests:

- `getMessagesForWindow` selects and returns `sender_id`.
- `SummaryResult` fixtures include `priorityMemberInsights`.
- Web-enrichment topic extraction includes priority-member generalizations and questions.
- Report HTML renders the new `重点成员洞察` section.

Integration-level behavior:

- Existing summary, delivery, chat, and web-enrichment tests remain passing.

## Non-Goals

- No D1 priority-member management table.
- No admin API for editing priority members.
- No real-time chat behavior changes.
- No separate report just for priority members.
- No forced amplification of priority members' casual chat.
