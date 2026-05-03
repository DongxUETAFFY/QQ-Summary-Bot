import type {
  ChatHistoryTurn,
  DeliveryTaskRecord,
  IngestMessagePayload,
  JobType,
  PendingSummaryJobRecord,
  PreparedSummaryJobRecord,
  SummaryMessage,
  SummaryResult
} from "../types";

interface SummaryJobRow {
  id: number;
  status: string;
}

interface SaveChatTurnInput {
  group_id: string;
  message_id: string;
  user_id: string;
  user_name: string;
  prompt: string;
  reply: string;
}

const STALE_SUMMARY_JOB_RECLAIM_MINUTES = 30;

export async function ensureMonitoredGroup(
  db: D1Database,
  groupId: string,
  groupName: string
): Promise<number> {
  await db
    .prepare(
      `INSERT INTO monitored_groups (platform_group_id, group_name, enabled)
       VALUES (?1, ?2, 1)
       ON CONFLICT(platform_group_id) DO UPDATE SET
         group_name = excluded.group_name,
         updated_at = CURRENT_TIMESTAMP`
    )
    .bind(groupId, groupName)
    .run();

  const row = await db
    .prepare(`SELECT id FROM monitored_groups WHERE platform_group_id = ?1`)
    .bind(groupId)
    .first<{ id: number }>();

  if (!row) {
    throw new Error("Failed to resolve monitored group");
  }

  return row.id;
}

export async function insertRawMessage(db: D1Database, payload: IngestMessagePayload): Promise<void> {
  const groupPk = await ensureMonitoredGroup(db, payload.group_id, payload.group_name);

  await db
    .prepare(
      `INSERT OR IGNORE INTO raw_messages
       (group_id, platform_message_id, sender_id, sender_name, content_text, raw_json, sent_at)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)`
    )
    .bind(
      groupPk,
      payload.message_id,
      payload.user_id,
      payload.user_name,
      payload.text,
      JSON.stringify(payload.raw_event),
      payload.sent_at
    )
    .run();
}

export async function getMessagesForWindow(
  db: D1Database,
  groupId: string,
  windowStart: string,
  windowEnd: string
): Promise<SummaryMessage[]> {
  const result = await db
    .prepare(
      `SELECT rm.sender_id, rm.sender_name, rm.content_text, rm.sent_at
       FROM raw_messages rm
       JOIN monitored_groups mg ON mg.id = rm.group_id
       WHERE mg.platform_group_id = ?1
         AND rm.sent_at >= ?2
         AND rm.sent_at <= ?3
       ORDER BY rm.sent_at ASC`
    )
    .bind(groupId, windowStart, windowEnd)
    .all<SummaryMessage>();

  return result.results;
}

export async function findOrCreateSummaryJob(
  db: D1Database,
  jobType: JobType,
  windowStart: string,
  windowEnd: string
): Promise<PreparedSummaryJobRecord> {
  await db
    .prepare(
      `INSERT OR IGNORE INTO summary_jobs (job_type, window_start, window_end, status)
       VALUES (?1, ?2, ?3, 'pending')`
    )
    .bind(jobType, windowStart, windowEnd)
    .run();

  const row = await db
    .prepare(
      `SELECT id, status FROM summary_jobs
       WHERE job_type = ?1 AND window_start = ?2 AND window_end = ?3`
    )
    .bind(jobType, windowStart, windowEnd)
    .first<SummaryJobRow>();

  if (!row) {
    throw new Error("Failed to resolve summary job");
  }

  return {
    summary_job_id: row.id,
    status: row.status
  };
}

export async function getPendingSummaryJobs(db: D1Database): Promise<PendingSummaryJobRecord[]> {
  const result = await db
    .prepare(
      `SELECT id as summary_job_id, job_type, window_start, window_end, status
       FROM summary_jobs
       WHERE status = 'pending'
          OR (
            status = 'processing'
            AND updated_at <= datetime('now', ?1)
          )
       ORDER BY window_end ASC
       LIMIT 5`
    )
    .bind(`-${STALE_SUMMARY_JOB_RECLAIM_MINUTES} minutes`)
    .all<PendingSummaryJobRecord>();

  return result.results;
}

export async function markSummaryProcessing(db: D1Database, summaryJobId: number): Promise<void> {
  await db
    .prepare(
      `UPDATE summary_jobs
       SET status = 'processing',
           error_message = NULL,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = ?1`
    )
    .bind(summaryJobId)
    .run();
}

export async function saveSummaryResult(
  db: D1Database,
  summaryJobId: number,
  result: SummaryResult,
  reportHtml: string
): Promise<void> {
  const priorityInsightLines = (result.priorityMemberInsights || [])
    .slice(0, 2)
    .map((item, index) => `${index + 1}. ${item.memberName || item.memberId} - ${item.generalization}`);

  const digestText = [
    "本时段最值得关注的 3 个学习点：",
    ...result.topTakeaways.map((item, index) => `${index + 1}. ${item}`),
    "",
    "值得继续追问：",
    ...result.openQuestions.map((item, index) => `${index + 1}. ${item}`),
    "",
    "日报补充回答：",
    ...(result.supplementalAnswers || []).slice(0, 2).map((item, index) => `${index + 1}. ${item.question}`),
    "",
    "建议方案：",
    ...(result.proposalSuggestions || []).slice(0, 2).map((item, index) => `${index + 1}. ${item.idea}`),
    "",
    "重点成员洞察：",
    ...priorityInsightLines,
    "",
    "PDF 已附带补充回答、建议方案、新概念解释和联网延伸资料。"
  ].join("\n");

  await db
    .prepare(
      `UPDATE summary_jobs
       SET status = 'completed',
           summary_text = ?2,
           deepening_text = ?3,
           chat_digest_text = ?4,
           term_explanations_json = ?5,
           report_html = ?6,
           pdf_status = 'ready',
           error_message = NULL,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = ?1`
    )
    .bind(
      summaryJobId,
      result.learningOverview,
      result.deepening,
      digestText,
      JSON.stringify(result.termExplanations),
      reportHtml
    )
    .run();
}

export async function markSummaryFailed(db: D1Database, summaryJobId: number, errorMessage: string): Promise<void> {
  await db
    .prepare(
      `UPDATE summary_jobs
       SET status = 'failed',
           error_message = ?2,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = ?1`
    )
    .bind(summaryJobId, errorMessage)
    .run();
}

export async function createDeliveryTask(
  db: D1Database,
  summaryJobId: number,
  recipientQQ: string,
  textPayload: string
): Promise<void> {
  await db
    .prepare(
      `INSERT OR IGNORE INTO delivery_tasks (summary_job_id, recipient_qq, text_payload, pdf_storage_key, status)
       VALUES (?1, ?2, ?3, 'inline', 'pending')`
    )
    .bind(summaryJobId, recipientQQ, textPayload)
    .run();
}

export async function getPendingDeliveries(db: D1Database): Promise<DeliveryTaskRecord[]> {
  const result = await db
    .prepare(
      `SELECT id, summary_job_id, recipient_qq, text_payload, status
       FROM delivery_tasks
       WHERE status IN ('pending', 'partial_failed')
       ORDER BY created_at ASC`
    )
    .all<DeliveryTaskRecord>();
  return result.results;
}

export async function markDeliveryAttempt(db: D1Database, deliveryTaskId: number): Promise<void> {
  await db
    .prepare(
      `UPDATE delivery_tasks
       SET attempt_count = attempt_count + 1,
           last_attempted_at = CURRENT_TIMESTAMP,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = ?1`
    )
    .bind(deliveryTaskId)
    .run();
}

export async function completeDeliveryTask(db: D1Database, deliveryTaskId: number): Promise<void> {
  await db
    .prepare(
      `UPDATE delivery_tasks
       SET status = 'delivered',
           delivered_at = CURRENT_TIMESTAMP,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = ?1`
    )
    .bind(deliveryTaskId)
    .run();
}

export async function failDeliveryTask(
  db: D1Database,
  deliveryTaskId: number,
  errorMessage: string,
  status = "failed"
): Promise<void> {
  await db
    .prepare(
      `UPDATE delivery_tasks
       SET status = ?2,
           last_error = ?3,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = ?1`
    )
    .bind(deliveryTaskId, status, errorMessage)
    .run();
}

export async function getDeliveryPdfHtml(
  db: D1Database,
  deliveryTaskId: number
): Promise<{ reportHtml: string; summaryJobId: number } | null> {
  const row = await db
    .prepare(
      `SELECT sj.id as summaryJobId, sj.report_html as reportHtml
       FROM delivery_tasks dt
       JOIN summary_jobs sj ON sj.id = dt.summary_job_id
       WHERE dt.id = ?1`
    )
    .bind(deliveryTaskId)
    .first<{ summaryJobId: number; reportHtml: string }>();

  if (!row || !row.reportHtml) {
    return null;
  }

  return row;
}

export async function getRecentChatTurns(
  db: D1Database,
  groupId: string,
  userId: string,
  limit = 3
): Promise<ChatHistoryTurn[]> {
  const result = await db
    .prepare(
      `SELECT user_prompt, assistant_reply, created_at
       FROM chat_turns
       WHERE platform_group_id = ?1
         AND platform_user_id = ?2
       ORDER BY created_at DESC, id DESC
       LIMIT ?3`
    )
    .bind(groupId, userId, limit)
    .all<ChatHistoryTurn>();

  return result.results.reverse();
}

export async function saveChatTurn(db: D1Database, input: SaveChatTurnInput): Promise<void> {
  await db
    .prepare(
      `INSERT OR REPLACE INTO chat_turns
       (platform_group_id, platform_user_id, platform_message_id, user_name, user_prompt, assistant_reply)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6)`
    )
    .bind(input.group_id, input.user_id, input.message_id, input.user_name, input.prompt, input.reply)
    .run();
}
