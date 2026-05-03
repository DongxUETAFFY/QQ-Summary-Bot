import { describe, expect, test, vi } from "vitest";
import {
  handleCompleteSummaryJob,
  handleFailSummaryJob,
  handleGetPendingSummaryJobs,
  handlePrepareSummaryJob
} from "../src/routes/summary-jobs";
import type { Env, SummaryResult } from "../src/types";

const dbMock = vi.hoisted(() => ({
  createDeliveryTask: vi.fn(async () => undefined),
  findOrCreateSummaryJob: vi.fn(async () => ({
    summary_job_id: 10,
    status: "pending"
  })),
  getPendingSummaryJobs: vi.fn(async () => [
    {
      summary_job_id: 10,
      job_type: "afternoon",
      window_start: "2026-04-24T00:00:00+08:00",
      window_end: "2026-04-24T14:59:59+08:00",
      status: "pending"
    }
  ]),
  getMessagesForWindow: vi.fn(async () => [
    {
      sender_id: "879600610",
      sender_name: "Alice",
      content_text: "Discussed RAG indexing",
      sent_at: "2026-04-23T15:00:00+08:00"
    }
  ]),
  markSummaryFailed: vi.fn(async () => undefined),
  markSummaryProcessing: vi.fn(async () => undefined),
  saveSummaryResult: vi.fn(async () => undefined)
}));

vi.mock("../src/lib/db", () => dbMock);
vi.mock("../src/lib/report", () => ({
  buildReportHtml: vi.fn(() => "<html>report</html>")
}));
vi.mock("../src/lib/web-enrichment", () => ({
  generateWebEnrichment: vi.fn(async () => ({
    relatedResources: [],
    latestBackground: [],
    extendedReading: []
  }))
}));

const env = {
  DB: {} as D1Database,
  AGENT_TOKEN: "token",
  VOLCENGINE_API_KEY: "key",
  VOLCENGINE_MODEL: "model",
  MONITORED_GROUP_ID: "1034714395",
  REPORT_RECIPIENT_QQ: "1572402422"
} as Env;

const summaryResult: SummaryResult = {
  learningOverview: "overview",
  topTakeaways: ["takeaway 1", "takeaway 2"],
  coreThemes: [
    {
      title: "RAG",
      focus: "retrieval",
      viewpoints: ["index quality matters"],
      conclusion: "good indexing improves answer quality"
    }
  ],
  deepening: "deepening",
  openQuestions: ["How should reranking be configured?"],
  smallTalkNote: "small talk",
  supplementalAnswers: [],
  proposalSuggestions: [],
  termExplanations: [],
  priorityMemberInsights: [
    {
      memberId: "879600610",
      memberName: "Alice",
      originalSignal: "MCP tool registration needs boundaries",
      restatement: "工具接入前要先定义能力边界",
      generalization: "工具能力边界设计",
      extensionQuestions: ["如何验证工具权限边界？"]
    }
  ]
};

describe("summary job routes", () => {
  test("lists pending summary jobs for the sync agent to process", async () => {
    const response = await handleGetPendingSummaryJobs(env);

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      jobs: [
        {
          summary_job_id: 10,
          job_type: "afternoon",
          window_start: "2026-04-24T00:00:00+08:00",
          window_end: "2026-04-24T14:59:59+08:00",
          status: "pending"
        }
      ]
    });
  });

  test("prepares a summary job and returns the stored messages", async () => {
    const response = await handlePrepareSummaryJob(
      new Request("https://example.com/api/internal/summary-jobs/prepare", {
        method: "POST",
        body: JSON.stringify({
          job_type: "night",
          at: "2026-04-23T23:59:00+08:00"
        })
      }),
      env
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      summary_job_id: 10,
      job_type: "night",
      window_label: "2026-04-23 15:00-23:58",
      status: "processing",
      already_completed: false,
      messages: [
        {
          sender_id: "879600610",
          sender_name: "Alice",
          content_text: "Discussed RAG indexing",
          sent_at: "2026-04-23T15:00:00+08:00"
        }
      ]
    });
    expect(dbMock.markSummaryProcessing).toHaveBeenCalledWith(env.DB, 10);
  });

  test("skips summary generation when the window is already completed", async () => {
    dbMock.findOrCreateSummaryJob.mockResolvedValueOnce({
      summary_job_id: 11,
      status: "completed"
    });

    const response = await handlePrepareSummaryJob(
      new Request("https://example.com/api/internal/summary-jobs/prepare", {
        method: "POST",
        body: JSON.stringify({
          job_type: "afternoon",
          at: "2026-04-24T15:00:00+08:00"
        })
      }),
      env
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      summary_job_id: 11,
      job_type: "afternoon",
      window_label: "2026-04-24 00:00-14:59",
      status: "completed",
      already_completed: true,
      messages: []
    });
    expect(dbMock.markSummaryProcessing).not.toHaveBeenCalledWith(env.DB, 11);
  });

  test("completes a summary job and creates a delivery task", async () => {
    const response = await handleCompleteSummaryJob(
      new Request("https://example.com/api/internal/summary-jobs/complete", {
        method: "POST",
        body: JSON.stringify({
          summary_job_id: 10,
          job_type: "night",
          window_label: "2026-04-23 15:00-23:58",
          summary: summaryResult
        })
      }),
      env
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ ok: true, summary_job_id: 10 });
    expect(dbMock.saveSummaryResult).toHaveBeenCalledWith(
      env.DB,
      10,
      expect.objectContaining({
        learningOverview: "overview",
        webEnrichment: {
          relatedResources: [],
          latestBackground: [],
          extendedReading: []
        }
      }),
      "<html>report</html>"
    );
    expect(dbMock.createDeliveryTask).toHaveBeenCalledWith(
      env.DB,
      10,
      "1572402422",
      expect.stringContaining("重点成员洞察")
    );
  });

  test("marks a summary job as failed", async () => {
    const response = await handleFailSummaryJob(
      new Request("https://example.com/api/internal/summary-jobs/fail", {
        method: "POST",
        body: JSON.stringify({
          summary_job_id: 10,
          error_message: "summary_generation_failed: timeout"
        })
      }),
      env
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ ok: true, summary_job_id: 10 });
    expect(dbMock.markSummaryFailed).toHaveBeenCalledWith(env.DB, 10, "summary_generation_failed: timeout");
  });
});
