import { getRecipientQQ } from "../config";
import { json } from "../lib/auth";
import {
  createDeliveryTask,
  findOrCreateSummaryJob,
  getMessagesForWindow,
  getPendingSummaryJobs,
  markSummaryFailed,
  markSummaryProcessing,
  saveSummaryResult
} from "../lib/db";
import { buildReportHtml } from "../lib/report";
import { getWindowForJob } from "../lib/time-window";
import { generateWebEnrichment } from "../lib/web-enrichment";
import type { Env, JobType, SummaryResult } from "../types";

interface PrepareSummaryJobPayload {
  job_type?: JobType;
  at?: string;
}

interface CompleteSummaryJobPayload {
  summary_job_id?: number;
  job_type?: JobType;
  window_label?: string;
  summary?: SummaryResult;
}

interface FailSummaryJobPayload {
  summary_job_id?: number;
  error_message?: string;
}

export async function handleGetPendingSummaryJobs(env: Env): Promise<Response> {
  const jobs = await getPendingSummaryJobs(env.DB);
  return json({ jobs });
}

function buildReportTitle(jobType: JobType): string {
  return jobType === "afternoon" ? "QQ群学习日报（00:00-14:59）" : "QQ群学习日报（15:00-23:58）";
}

function buildDigest(title: string, summary: SummaryResult, hasWebEnrichment: boolean): string {
  const priorityInsightLines = (summary.priorityMemberInsights || [])
    .slice(0, 2)
    .map((item, index) => `重点成员洞察 ${index + 1}: ${item.memberName || item.memberId} - ${item.generalization}`);

  return [
    `【${title}】`,
    "",
    ...summary.topTakeaways.slice(0, 3).map((item, index) => `${index + 1}. ${item}`),
    "",
    ...summary.openQuestions.slice(0, 2).map((item, index) => `追问 ${index + 1}: ${item}`),
    "",
    ...summary.supplementalAnswers.slice(0, 2).map((item, index) => `补答 ${index + 1}: ${item.question}`),
    "",
    ...summary.proposalSuggestions.slice(0, 2).map((item, index) => `建议 ${index + 1}: ${item.idea}`),
    "",
    ...priorityInsightLines,
    "",
    hasWebEnrichment
      ? "完整版 PDF 已附带补充回答、建议方案、新潮观点与名词解释、相关资料补充、最新背景信息、延伸阅读。"
      : "完整版 PDF 已附带补充回答、建议方案、新潮观点与名词解释。"
  ].join("\n");
}

export async function handlePrepareSummaryJob(request: Request, env: Env): Promise<Response> {
  const payload = (await request.json()) as PrepareSummaryJobPayload;
  if (!payload.job_type) {
    return json({ error: "missing_job_type" }, 400);
  }

  if (!env.MONITORED_GROUP_ID) {
    return json({ error: "missing_monitored_group_id" }, 500);
  }

  const date = new Date(payload.at || Date.now());
  const window = getWindowForJob(date, payload.job_type);
  const prepared = await findOrCreateSummaryJob(env.DB, payload.job_type, window.windowStart, window.windowEnd);

  if (prepared.status === "completed") {
    return json({
      summary_job_id: prepared.summary_job_id,
      job_type: payload.job_type,
      window_label: window.label,
      status: prepared.status,
      already_completed: true,
      messages: []
    });
  }

  await markSummaryProcessing(env.DB, prepared.summary_job_id);
  const messages = await getMessagesForWindow(env.DB, env.MONITORED_GROUP_ID, window.windowStart, window.windowEnd);

  return json({
    summary_job_id: prepared.summary_job_id,
    job_type: payload.job_type,
    window_label: window.label,
    status: "processing",
    already_completed: false,
    messages
  });
}

export async function handleCompleteSummaryJob(request: Request, env: Env): Promise<Response> {
  const payload = (await request.json()) as CompleteSummaryJobPayload;
  if (!payload.summary_job_id || !payload.job_type || !payload.window_label || !payload.summary) {
    return json({ error: "missing_fields" }, 400);
  }

  const webEnrichment = await generateWebEnrichment(env, payload.summary);
  const enrichedSummary = webEnrichment ? { ...payload.summary, webEnrichment } : payload.summary;
  const title = buildReportTitle(payload.job_type);
  const reportHtml = buildReportHtml(title, payload.window_label, enrichedSummary);

  await saveSummaryResult(env.DB, payload.summary_job_id, enrichedSummary, reportHtml);
  await createDeliveryTask(
    env.DB,
    payload.summary_job_id,
    getRecipientQQ(env),
    buildDigest(title, enrichedSummary, Boolean(enrichedSummary.webEnrichment))
  );

  return json({ ok: true, summary_job_id: payload.summary_job_id });
}

export async function handleFailSummaryJob(request: Request, env: Env): Promise<Response> {
  const payload = (await request.json()) as FailSummaryJobPayload;
  if (!payload.summary_job_id || !payload.error_message) {
    return json({ error: "missing_fields" }, 400);
  }

  await markSummaryFailed(env.DB, payload.summary_job_id, payload.error_message);
  return json({ ok: true, summary_job_id: payload.summary_job_id });
}
