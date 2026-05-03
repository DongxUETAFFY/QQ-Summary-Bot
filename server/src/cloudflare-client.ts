import type {
  DeliveryTask,
  GroupChatCommandPayload,
  JobType,
  PendingSummaryJob,
  PreparedSummaryJob,
  ServerConfig,
  SummaryResult
} from "./types.js";

const GROUP_REPLY_TIMEOUT_MS = 18_000;

function isAbortTimeoutError(error: unknown): boolean {
  return error === "timeout" || (error instanceof Error && error.name === "AbortError");
}

export class CloudflareClient {
  constructor(private readonly config: ServerConfig) {}

  private get headers(): HeadersInit {
    return {
      "content-type": "application/json",
      "x-agent-token": this.config.agentToken
    };
  }

  async ingestMessage(payload: {
    group_id: string;
    group_name: string;
    message_id: string;
    user_id: string;
    user_name: string;
    text: string;
    raw_event: unknown;
    sent_at: string;
  }): Promise<void> {
    const response = await fetch(`${this.config.workerBaseUrl}/api/ingest/message`, {
      method: "POST",
      headers: this.headers,
      body: JSON.stringify(payload)
    });

    if (!response.ok) {
      throw new Error(`Failed to ingest message: ${response.status} ${await response.text()}`);
    }
  }

  async getPendingDeliveries(): Promise<DeliveryTask[]> {
    const response = await fetch(`${this.config.workerBaseUrl}/api/agent/pending-deliveries`, {
      headers: this.headers
    });

    if (!response.ok) {
      throw new Error(`Failed to fetch pending deliveries: ${response.status} ${await response.text()}`);
    }

    const data = (await response.json()) as { tasks: DeliveryTask[] };
    return data.tasks;
  }

  async reportDeliveryResult(taskId: number, success: boolean, textSent: boolean, errorMessage?: string): Promise<void> {
    const response = await fetch(`${this.config.workerBaseUrl}/api/agent/delivery-result`, {
      method: "POST",
      headers: this.headers,
      body: JSON.stringify({
        task_id: taskId,
        success,
        text_sent: textSent,
        error_message: errorMessage
      })
    });

    if (!response.ok) {
      throw new Error(`Failed to report delivery result: ${response.status} ${await response.text()}`);
    }
  }

  async downloadPdf(task: DeliveryTask): Promise<ArrayBuffer> {
    const response = await fetch(`${this.config.workerBaseUrl}${task.pdf_url}`, {
      headers: {
        "x-agent-token": this.config.agentToken
      }
    });

    if (!response.ok) {
      throw new Error(`Failed to download PDF: ${response.status} ${await response.text()}`);
    }

    return response.arrayBuffer();
  }

  async getGroupReply(payload: GroupChatCommandPayload): Promise<string> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort("timeout"), GROUP_REPLY_TIMEOUT_MS);
    let response: Response;

    try {
      response = await fetch(`${this.config.workerBaseUrl}/api/internal/chat-command`, {
        method: "POST",
        headers: this.headers,
        body: JSON.stringify(payload),
        signal: controller.signal
      });
    } catch (error) {
      if (isAbortTimeoutError(error)) {
        throw new Error("Group reply request timed out");
      }
      throw error;
    } finally {
      clearTimeout(timer);
    }

    if (!response.ok) {
      throw new Error(`Failed to get group reply: ${response.status} ${await response.text()}`);
    }

    const data = (await response.json()) as { reply: string };
    return data.reply;
  }

  async prepareSummaryJob(jobType: JobType, at: string): Promise<PreparedSummaryJob> {
    const response = await fetch(`${this.config.workerBaseUrl}/api/internal/summary-jobs/prepare`, {
      method: "POST",
      headers: this.headers,
      body: JSON.stringify({
        job_type: jobType,
        at
      })
    });

    if (!response.ok) {
      throw new Error(`Failed to prepare summary job: ${response.status} ${await response.text()}`);
    }

    return (await response.json()) as PreparedSummaryJob;
  }

  async getPendingSummaryJobs(): Promise<PendingSummaryJob[]> {
    const response = await fetch(`${this.config.workerBaseUrl}/api/internal/summary-jobs/pending`, {
      headers: this.headers
    });

    if (!response.ok) {
      throw new Error(`Failed to fetch pending summary jobs: ${response.status} ${await response.text()}`);
    }

    const data = (await response.json()) as { jobs: PendingSummaryJob[] };
    return data.jobs;
  }

  async completeSummaryJob(payload: {
    summary_job_id: number;
    job_type: JobType;
    window_label: string;
    summary: SummaryResult;
  }): Promise<void> {
    const response = await fetch(`${this.config.workerBaseUrl}/api/internal/summary-jobs/complete`, {
      method: "POST",
      headers: this.headers,
      body: JSON.stringify(payload)
    });

    if (!response.ok) {
      throw new Error(`Failed to complete summary job: ${response.status} ${await response.text()}`);
    }
  }

  async failSummaryJob(summaryJobId: number, errorMessage: string): Promise<void> {
    const response = await fetch(`${this.config.workerBaseUrl}/api/internal/summary-jobs/fail`, {
      method: "POST",
      headers: this.headers,
      body: JSON.stringify({
        summary_job_id: summaryJobId,
        error_message: errorMessage
      })
    });

    if (!response.ok) {
      throw new Error(`Failed to fail summary job: ${response.status} ${await response.text()}`);
    }
  }
}
