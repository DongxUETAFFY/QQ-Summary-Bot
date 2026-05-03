import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import type {
  JobType,
  PendingSummaryJob,
  PreparedSummaryJob,
  ServerConfig,
  SummaryMessage,
  SummaryResult
} from "./types.js";
import { CloudflareClient } from "./cloudflare-client.js";
import { requestSummaryCompletion } from "./summary-volcengine-client.js";

const MAX_MERGED_MESSAGES = 60;
const MAX_TRANSCRIPT_CHARS = 6000;
const MAX_MESSAGE_CHARS = 280;

type ScheduledSlot = {
  jobType: JobType;
  hour: number;
  minute: number;
};

const SCHEDULED_SLOTS: ScheduledSlot[] = [
  { jobType: "afternoon", hour: 15, minute: 0 },
  { jobType: "night", hour: 23, minute: 59 }
];

const triggeredScheduleKeys = new Set<string>();
const activeSummaryKeys = new Set<string>();
const processedScheduleKeys = new Set<string>();
let processedStateLoaded = false;

type SummaryJobClient = Pick<CloudflareClient, "prepareSummaryJob" | "completeSummaryJob" | "failSummaryJob">;
type PendingSummaryJobClient = SummaryJobClient & Pick<CloudflareClient, "getPendingSummaryJobs">;
type GenerateSummaryFn = (config: ServerConfig, messages: SummaryMessage[]) => Promise<SummaryResult>;

function getProcessedStatePath(config: ServerConfig): string {
  return path.join(config.downloadDir, "summary-schedule-state.json");
}

async function loadProcessedScheduleKeys(config: ServerConfig): Promise<void> {
  if (processedStateLoaded) {
    return;
  }

  processedStateLoaded = true;
  try {
    const raw = await readFile(getProcessedStatePath(config), "utf8");
    const normalized = raw.replace(/^\uFEFF/, "").trim();
    if (!normalized) {
      return;
    }

    const parsed = JSON.parse(normalized) as { processedKeys?: string[] };
    for (const key of parsed.processedKeys || []) {
      processedScheduleKeys.add(key);
    }
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return;
    }

    if (error instanceof SyntaxError) {
      console.warn("summary-runner: ignoring corrupt processed-state file", error.message);
      return;
    }

    throw error;
  }
}

async function markScheduleProcessed(config: ServerConfig, scheduleKey: string): Promise<void> {
  await loadProcessedScheduleKeys(config);
  if (processedScheduleKeys.has(scheduleKey)) {
    return;
  }

  processedScheduleKeys.add(scheduleKey);
  await mkdir(config.downloadDir, { recursive: true });
  await writeFile(
    getProcessedStatePath(config),
    JSON.stringify({ processedKeys: Array.from(processedScheduleKeys).sort() }, null, 2),
    "utf8"
  );
}

function getShanghaiParts(date: Date) {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false
  });

  const parts = formatter.formatToParts(date);
  const get = (type: string) => parts.find((part) => part.type === type)?.value || "";

  return {
    year: get("year"),
    month: get("month"),
    day: get("day"),
    hour: Number(get("hour")),
    minute: Number(get("minute")),
    second: Number(get("second"))
  };
}

function decodeHtmlEntities(value: string): string {
  return value
    .replaceAll("&amp;", "&")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&#39;", "'");
}

export function sanitizeSummaryMessageText(value: string): string {
  return decodeHtmlEntities(value)
    .replace(/\[CQ:image[^\]]*\]/gi, "[图片]")
    .replace(/\[CQ:reply[^\]]*\]/gi, "")
    .replace(/\[CQ:at,qq=\d+\]/gi, "@群友")
    .replace(/\[CQ:[^\]]*\]/gi, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function compactSummaryMessages(messages: SummaryMessage[]): SummaryMessage[] {
  const sanitized = messages
    .map((message) => ({
      ...message,
      content_text: sanitizeSummaryMessageText(message.content_text).slice(0, MAX_MESSAGE_CHARS)
    }))
    .filter((message) => message.content_text && message.content_text !== "[图片]");

  const merged: SummaryMessage[] = [];

  for (const message of sanitized) {
    const previous = merged.at(-1);
    if (previous && previous.sender_id === message.sender_id && previous.sender_name === message.sender_name) {
      previous.content_text = `${previous.content_text} / ${message.content_text}`.slice(0, MAX_MESSAGE_CHARS * 2);
      previous.sent_at = message.sent_at;
      continue;
    }
    merged.push({ ...message });
  }

  const limited = merged.slice(-MAX_MERGED_MESSAGES);
  const transcript = limited
    .map((message) => `[${message.sent_at}] ${message.sender_name}: ${message.content_text}`)
    .join("\n");

  if (transcript.length <= MAX_TRANSCRIPT_CHARS) {
    return limited;
  }

  const trimmed: SummaryMessage[] = [];
  let currentChars = 0;
  for (const message of limited) {
    const row = `[${message.sent_at}] ${message.sender_name}: ${message.content_text}`;
    if (currentChars + row.length > MAX_TRANSCRIPT_CHARS) {
      break;
    }
    trimmed.push(message);
    currentChars += row.length + 1;
  }

  return trimmed.length > 0 ? trimmed : limited.slice(0, 10);
}

export function buildSummaryPrompt(messages: SummaryMessage[], priorityMemberIds = new Set<string>()): string {
  const compacted = compactSummaryMessages(messages);
  const transcript = compacted
    .map((message) => formatTranscriptRow(message, priorityMemberIds))
    .join("\n");
  const hasPriorityMessages = compacted.some((message) => isPriorityMember(message, priorityMemberIds));

  return [
    "You are preparing a Chinese learning-focused QQ group digest.",
    "Prioritize frontier engineering, AI agent, software architecture, product methodology, and workflow discussion over generic chat volume.",
    "A high-signal single-message insight must be promoted even if it appears only once; do not bury it just because the surrounding chat is casual.",
    "Examples of frontier engineering signals include SDD, TDD, DDD, agentic coding workflows, MCP, RAG, evals, context engineering, AI-native repositories, and human-agent collaboration patterns.",
    "When a brief message mentions SDD + TDD + DDD or similar methodology combinations, make it a core theme or takeaway, explain the relationship, and add actionable next steps.",
    "Treat casual chat as low priority and summarize it in one short note.",
    "Return valid JSON only. Do not wrap it in markdown code fences.",
    "Use concise Chinese prose in every field.",
    "Besides summarizing what the group already discussed, also add value by answering important unresolved questions and turning half-formed ideas into practical suggestions.",
    "Identify explicit questions that were asked but not fully answered in the chat, then output them in supplementalAnswers with question and answer.",
    "Identify half-formed ideas, requests for suggestions, requests for a framework, or early drafts seeking feedback, then output them in proposalSuggestions with idea, challenge, recommendation, and nextSteps.",
    "Use termExplanations for compact frontier terms and abbreviations, especially SDD, TDD, DDD, MCP, RAG, eval, harness, context engineering, and agent workflow.",
    "Priority member knowledge signals: messages marked with \"(priority)\" come from configured high-signal members. Only amplify their learning, engineering, product, workflow, architecture, AI, tooling, research, or methodology content; do not amplify pure small talk. For each useful priority signal, restate it clearly, generalize it into a reusable concept or method, and propose follow-up questions in priorityMemberInsights.",
    hasPriorityMessages
      ? "The transcript contains priority member messages. Preserve their useful knowledge signals even when they are brief."
      : "The transcript contains no configured priority member messages; return priorityMemberInsights as an empty array unless a priority marker is present.",
    'Schema: {"learningOverview":"string","topTakeaways":["string"],"coreThemes":[{"title":"string","focus":"string","viewpoints":["string"],"conclusion":"string"}],"deepening":"string","openQuestions":["string"],"smallTalkNote":"string","supplementalAnswers":[{"question":"string","answer":"string"}],"proposalSuggestions":[{"idea":"string","challenge":"string","recommendation":"string","nextSteps":["string"]}],"termExplanations":[{"term":"string","definition":"string","contextMeaning":"string","whyItMatters":"string","distinction":"string","example":"string"}],"priorityMemberInsights":[{"memberId":"string","memberName":"string","originalSignal":"string","restatement":"string","generalization":"string","extensionQuestions":["string"]}]}',
    "Chat transcript:",
    transcript
  ].join("\n");
}

function stripMarkdownCodeFence(value: string): string {
  return value.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "").trim();
}

function extractJsonObject(value: string): string {
  const stripped = stripMarkdownCodeFence(value);
  const start = stripped.indexOf("{");
  const end = stripped.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) {
    throw new Error("Summary model did not return JSON");
  }
  return stripped.slice(start, end + 1);
}

function defaultSummaryResult(): SummaryResult {
  return {
    learningOverview: "本时段没有足够的高价值学习讨论，暂不生成深入总结。",
    topTakeaways: ["本时段高价值知识讨论较少。"],
    coreThemes: [],
    deepening: "建议等待下一个时间窗口，或在群内围绕具体主题继续展开讨论。",
    openQuestions: [],
    smallTalkNote: "本时段以闲聊或零散交流为主。",
    supplementalAnswers: [],
    proposalSuggestions: [],
    termExplanations: [],
    priorityMemberInsights: []
  };
}

function isPriorityMember(message: SummaryMessage, priorityMemberIds: Set<string>): boolean {
  return priorityMemberIds.has(message.sender_id);
}

function formatTranscriptRow(message: SummaryMessage, priorityMemberIds: Set<string>): string {
  const marker = isPriorityMember(message, priorityMemberIds) ? " (priority)" : "";
  return `[${message.sent_at}] ${message.sender_name}${marker}: ${message.content_text}`;
}

export async function generateSummaryFromMessages(
  config: ServerConfig,
  messages: SummaryMessage[]
): Promise<SummaryResult> {
  const compacted = compactSummaryMessages(messages);
  if (compacted.length === 0) {
    return defaultSummaryResult();
  }

  const raw = await requestSummaryCompletion(config, buildSummaryPrompt(compacted, config.priorityMemberIds));
  const parsed = JSON.parse(extractJsonObject(raw)) as SummaryResult;
  const fallback = defaultSummaryResult();

  return {
    learningOverview: parsed.learningOverview || fallback.learningOverview,
    topTakeaways: Array.isArray(parsed.topTakeaways) ? parsed.topTakeaways.slice(0, 3) : fallback.topTakeaways,
    coreThemes: Array.isArray(parsed.coreThemes) ? parsed.coreThemes.slice(0, 4) : [],
    deepening: parsed.deepening || fallback.deepening,
    openQuestions: Array.isArray(parsed.openQuestions) ? parsed.openQuestions.slice(0, 3) : [],
    smallTalkNote: parsed.smallTalkNote || fallback.smallTalkNote,
    supplementalAnswers: Array.isArray(parsed.supplementalAnswers) ? parsed.supplementalAnswers.slice(0, 3) : [],
    proposalSuggestions: Array.isArray(parsed.proposalSuggestions) ? parsed.proposalSuggestions.slice(0, 3) : [],
    termExplanations: Array.isArray(parsed.termExplanations) ? parsed.termExplanations.slice(0, 6) : [],
    priorityMemberInsights: Array.isArray(parsed.priorityMemberInsights)
      ? parsed.priorityMemberInsights.slice(0, 5)
      : []
  };
}

function toScheduleKey(jobType: JobType, date: Date): string {
  const parts = getShanghaiParts(date);
  return `${jobType}:${parts.year}-${parts.month}-${parts.day}`;
}

export function getMatchingScheduledJob(date: Date): { jobType: JobType; scheduleKey: string } | null {
  const parts = getShanghaiParts(date);
  const match = SCHEDULED_SLOTS.find((slot) => slot.hour === parts.hour && slot.minute === parts.minute);
  if (!match) {
    return null;
  }

  return {
    jobType: match.jobType,
    scheduleKey: toScheduleKey(match.jobType, date)
  };
}

export async function runServerSummaryJob(
  config: ServerConfig,
  cloudflareClient: SummaryJobClient,
  date: Date,
  jobType: JobType,
  generateSummary: GenerateSummaryFn = generateSummaryFromMessages
): Promise<void> {
  await runSummaryJobForTimestamp(config, cloudflareClient, date.toISOString(), jobType, generateSummary);
}

async function runSummaryJobForTimestamp(
  config: ServerConfig,
  cloudflareClient: SummaryJobClient,
  at: string,
  jobType: JobType,
  generateSummary: GenerateSummaryFn
): Promise<"completed" | "skipped"> {
  let prepared: PreparedSummaryJob | null = null;

  try {
    prepared = await cloudflareClient.prepareSummaryJob(jobType, at);
    if (prepared.already_completed) {
      return "skipped";
    }
    const summary = await generateSummary(config, prepared.messages);
    await cloudflareClient.completeSummaryJob({
      summary_job_id: prepared.summary_job_id,
      job_type: prepared.job_type,
      window_label: prepared.window_label,
      summary
    });
    return "completed";
  } catch (error) {
    if (prepared) {
      const message = error instanceof Error ? error.message : String(error);
      await cloudflareClient.failSummaryJob(prepared.summary_job_id, message);
    }
    throw error;
  }
}

function toPendingActiveKey(job: PendingSummaryJob): string {
  return `pending:${job.summary_job_id}`;
}

function getScheduleKey(jobType: JobType, date: Date): string {
  return toScheduleKey(jobType, date);
}

function buildShanghaiDate(year: string, month: string, day: string, hour: number, minute: number): Date {
  return new Date(`${year}-${month}-${day}T${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}:00+08:00`);
}

function getCatchUpCandidates(now: Date): Array<{ jobType: JobType; scheduleKey: string; at: Date }> {
  const current = getShanghaiParts(now);
  const candidates: Array<{ jobType: JobType; scheduleKey: string; at: Date }> = [];

  for (const slot of SCHEDULED_SLOTS) {
    const at = buildShanghaiDate(current.year, current.month, current.day, slot.hour, slot.minute);
    if (at.getTime() <= now.getTime()) {
      candidates.push({
        jobType: slot.jobType,
        scheduleKey: getScheduleKey(slot.jobType, at),
        at
      });
    }
  }

  return candidates.sort((left, right) => left.at.getTime() - right.at.getTime());
}

export async function runDuePendingSummaryJobs(
  config: ServerConfig,
  cloudflareClient: PendingSummaryJobClient,
  generateSummary: GenerateSummaryFn = generateSummaryFromMessages
): Promise<void> {
  await loadProcessedScheduleKeys(config);
  const jobs = await cloudflareClient.getPendingSummaryJobs();

  for (const job of jobs) {
    const activeKey = toPendingActiveKey(job);
    if (activeSummaryKeys.has(activeKey)) {
      continue;
    }

    activeSummaryKeys.add(activeKey);
    try {
      const outcome = await runSummaryJobForTimestamp(config, cloudflareClient, job.window_end, job.job_type, generateSummary);
      if (outcome === "completed" || outcome === "skipped") {
        await markScheduleProcessed(config, getScheduleKey(job.job_type, new Date(job.window_end)));
      }
    } finally {
      activeSummaryKeys.delete(activeKey);
    }
  }
}

export async function runScheduledSummaryTick(
  config: ServerConfig,
  cloudflareClient: CloudflareClient,
  now = new Date(),
  generateSummary: GenerateSummaryFn = generateSummaryFromMessages
): Promise<void> {
  await runDuePendingSummaryJobs(config, cloudflareClient, generateSummary);
  await loadProcessedScheduleKeys(config);

  for (const candidate of getCatchUpCandidates(now)) {
    if (
      triggeredScheduleKeys.has(candidate.scheduleKey) ||
      processedScheduleKeys.has(candidate.scheduleKey) ||
      activeSummaryKeys.has(candidate.scheduleKey)
    ) {
      continue;
    }

    activeSummaryKeys.add(candidate.scheduleKey);
    try {
      await runServerSummaryJob(config, cloudflareClient, candidate.at, candidate.jobType, generateSummary);
      triggeredScheduleKeys.add(candidate.scheduleKey);
      await markScheduleProcessed(config, candidate.scheduleKey);
    } finally {
      activeSummaryKeys.delete(candidate.scheduleKey);
    }
  }
}

export function resetSummaryScheduleStateForTests(): void {
  triggeredScheduleKeys.clear();
  activeSummaryKeys.clear();
  processedScheduleKeys.clear();
  processedStateLoaded = false;
}
