import { mkdir, rm, writeFile } from "node:fs/promises";
import { beforeEach, describe, expect, test, vi } from "vitest";
import {
  buildSummaryPrompt,
  compactSummaryMessages,
  getMatchingScheduledJob,
  resetSummaryScheduleStateForTests,
  runScheduledSummaryTick,
  runDuePendingSummaryJobs,
  sanitizeSummaryMessageText
} from "../src/summary-runner.js";
import type { PreparedSummaryJob, ServerConfig, SummaryResult } from "../src/types.js";

const config = {
  volcengineApiKey: "key",
  volcengineModel: "model",
  volcengineBaseUrl: "https://example.com/api/coding/v3",
  downloadDir: "E:/duihua/.tmp/test-summary-runner",
  priorityMemberIds: new Set(["879600610"])
} as ServerConfig;

const summary: SummaryResult = {
  learningOverview: "overview",
  topTakeaways: ["takeaway"],
  coreThemes: [],
  deepening: "deepening",
  openQuestions: [],
  smallTalkNote: "small talk",
  supplementalAnswers: [],
  proposalSuggestions: [],
  termExplanations: [],
  priorityMemberInsights: []
};

beforeEach(async () => {
  await rm(config.downloadDir, { recursive: true, force: true });
  await mkdir(config.downloadDir, { recursive: true });
  resetSummaryScheduleStateForTests();
});

describe("summary runner helpers", () => {
  test("sanitizes CQ rich text before sending it to the summary model", () => {
    expect(
      sanitizeSummaryMessageText(
        "[CQ:reply,id=1][CQ:at,qq=12345] [CQ:image,file=abc.png,url=https://example.com/x] Harness 怎么办 &amp; spec"
      )
    ).toBe("@群友 [图片] Harness 怎么办 & spec");
  });

  test("merges consecutive messages from the same sender", () => {
    const merged = compactSummaryMessages([
      {
        sender_id: "42",
        sender_name: "Alice",
        content_text: "第一句",
        sent_at: "2026-04-23T15:00:00+08:00"
      },
      {
        sender_id: "42",
        sender_name: "Alice",
        content_text: "第二句",
        sent_at: "2026-04-23T15:00:01+08:00"
      },
      {
        sender_id: "43",
        sender_name: "Bob",
        content_text: "第三句",
        sent_at: "2026-04-23T15:00:02+08:00"
      }
    ]);

    expect(merged).toHaveLength(2);
    expect(merged[0]?.content_text).toContain("第一句 / 第二句");
  });

  test("includes supplemental answers and proposal suggestions in the prompt schema", () => {
    const prompt = buildSummaryPrompt([
      {
        sender_id: "879600610",
        sender_name: "pr4yer",
        content_text: "@AI-Centric 有没有最新的 harness 实践，比如怎么构建 AI 友好的 repo，怎么写 spec",
        sent_at: "2026-04-23T23:02:29+08:00"
      }
    ], config.priorityMemberIds);

    expect(prompt).toContain("supplementalAnswers");
    expect(prompt).toContain("proposalSuggestions");
    expect(prompt).toContain("priorityMemberInsights");
    expect(prompt).toContain("Identify explicit questions");
    expect(prompt).toContain("Identify half-formed ideas");
  });

  test("marks configured priority member messages in the transcript", () => {
    const prompt = buildSummaryPrompt(
      [
        {
          sender_id: "879600610",
          sender_name: "PriorityAlice",
          content_text: "MCP 工具注册应该先做能力边界，再考虑插件市场。",
          sent_at: "2026-04-23T20:00:00+08:00"
        },
        {
          sender_id: "123",
          sender_name: "Bob",
          content_text: "普通消息",
          sent_at: "2026-04-23T20:01:00+08:00"
        }
      ],
      config.priorityMemberIds
    );

    expect(prompt).toContain("Priority member knowledge signals");
    expect(prompt).toContain("PriorityAlice (priority)");
    expect(prompt).toContain("Bob: 普通消息");
    expect(prompt).not.toContain("Bob (priority)");
  });

  test("prioritizes frontier engineering signals even when mentioned briefly", () => {
    const prompt = buildSummaryPrompt([
      {
        sender_id: "1",
        sender_name: "Alice",
        content_text: "今天水群好多，晚上吃啥？",
        sent_at: "2026-04-23T20:00:00+08:00"
      },
      {
        sender_id: "2",
        sender_name: "Bob",
        content_text: "可以试试 SDD + TDD + DDD，让 agent 写代码更可控。",
        sent_at: "2026-04-23T20:01:00+08:00"
      }
    ]);

    expect(prompt).toContain("frontier engineering");
    expect(prompt).toContain("single-message");
    expect(prompt).toContain("SDD");
    expect(prompt).toContain("TDD");
    expect(prompt).toContain("DDD");
    expect(prompt).toContain("termExplanations");
    expect(prompt).toContain("proposalSuggestions");
  });

  test("only matches the configured Shanghai schedule minutes", () => {
    expect(getMatchingScheduledJob(new Date("2026-04-24T07:00:00.000Z"))).toEqual({
      jobType: "afternoon",
      scheduleKey: "afternoon:2026-04-24"
    });

    expect(getMatchingScheduledJob(new Date("2026-04-24T15:59:00.000Z"))).toEqual({
      jobType: "night",
      scheduleKey: "night:2026-04-24"
    });

    expect(getMatchingScheduledJob(new Date("2026-04-24T15:58:00.000Z"))).toBeNull();
  });
});

describe("runDuePendingSummaryJobs", () => {
  test("processes pending jobs already created by the Worker scheduler", async () => {
    const prepared: PreparedSummaryJob = {
      summary_job_id: 10,
      job_type: "afternoon",
      window_label: "2026-04-24 00:00-14:59",
      messages: [
        {
          sender_name: "Alice",
          sender_id: "42",
          content_text: "RAG 召回怎么评估？",
          sent_at: "2026-04-24T08:00:00+08:00"
        }
      ]
    };
    const cloudflareClient = {
      getPendingSummaryJobs: vi.fn(async () => [
        {
          summary_job_id: 10,
          job_type: "afternoon",
          window_start: "2026-04-24T00:00:00+08:00",
          window_end: "2026-04-24T14:59:59+08:00"
        }
      ]),
      prepareSummaryJob: vi.fn(async () => prepared),
      completeSummaryJob: vi.fn(async () => undefined),
      failSummaryJob: vi.fn(async () => undefined)
    };
    const generateSummary = vi.fn(async () => summary);

    await runDuePendingSummaryJobs(config, cloudflareClient, generateSummary);

    expect(cloudflareClient.prepareSummaryJob).toHaveBeenCalledWith("afternoon", "2026-04-24T14:59:59+08:00");
    expect(cloudflareClient.completeSummaryJob).toHaveBeenCalledWith({
      summary_job_id: 10,
      job_type: "afternoon",
      window_label: "2026-04-24 00:00-14:59",
      summary
    });
    expect(cloudflareClient.failSummaryJob).not.toHaveBeenCalled();
  });
});

describe("runScheduledSummaryTick", () => {
  test("catches up a missed afternoon report after the scheduled minute has passed", async () => {
    const prepared: PreparedSummaryJob = {
      summary_job_id: 21,
      job_type: "afternoon",
      window_label: "2026-04-24 00:00-14:59",
      status: "processing",
      already_completed: false,
      messages: [
        {
          sender_name: "Alice",
          sender_id: "42",
          content_text: "Harness 和 spec 怎么写？",
          sent_at: "2026-04-24T13:00:00+08:00"
        }
      ]
    };
    const cloudflareClient = {
      getPendingSummaryJobs: vi.fn(async () => []),
      prepareSummaryJob: vi.fn(async () => prepared),
      completeSummaryJob: vi.fn(async () => undefined),
      failSummaryJob: vi.fn(async () => undefined)
    };
    const generateSummary = vi.fn(async () => summary);

    await runScheduledSummaryTick(
      config,
      cloudflareClient as unknown as any,
      new Date("2026-04-24T09:38:00.000Z"),
      generateSummary
    );

    expect(cloudflareClient.prepareSummaryJob).toHaveBeenCalledWith("afternoon", "2026-04-24T07:00:00.000Z");
    expect(cloudflareClient.completeSummaryJob).toHaveBeenCalledWith({
      summary_job_id: 21,
      job_type: "afternoon",
      window_label: "2026-04-24 00:00-14:59",
      summary
    });
  });

  test("does not regenerate a report that is already completed", async () => {
    const cloudflareClient = {
      getPendingSummaryJobs: vi.fn(async () => []),
      prepareSummaryJob: vi.fn(async () => ({
        summary_job_id: 22,
        job_type: "afternoon",
        window_label: "2026-04-25 00:00-14:59",
        status: "completed",
        already_completed: true,
        messages: []
      })),
      completeSummaryJob: vi.fn(async () => undefined),
      failSummaryJob: vi.fn(async () => undefined)
    };
    const generateSummary = vi.fn(async () => summary);

    await runScheduledSummaryTick(
      config,
      cloudflareClient as unknown as any,
      new Date("2026-04-25T09:38:00.000Z"),
      generateSummary
    );

    expect(cloudflareClient.prepareSummaryJob).toHaveBeenCalled();
    expect(generateSummary).not.toHaveBeenCalled();
    expect(cloudflareClient.completeSummaryJob).not.toHaveBeenCalled();
  });

  test("ignores a corrupt processed-state file instead of crashing the sync agent", async () => {
    await writeFile(`${config.downloadDir}/summary-schedule-state.json`, "{ bad json", "utf8");

    const prepared: PreparedSummaryJob = {
      summary_job_id: 23,
      job_type: "afternoon",
      window_label: "2026-04-25 00:00-14:59",
      status: "processing",
      already_completed: false,
      messages: [
        {
          sender_name: "Alice",
          sender_id: "42",
          content_text: "How should we write AI-friendly specs?",
          sent_at: "2026-04-25T13:00:00+08:00"
        }
      ]
    };
    const cloudflareClient = {
      getPendingSummaryJobs: vi.fn(async () => []),
      prepareSummaryJob: vi.fn(async () => prepared),
      completeSummaryJob: vi.fn(async () => undefined),
      failSummaryJob: vi.fn(async () => undefined)
    };
    const generateSummary = vi.fn(async () => summary);

    await expect(
      runScheduledSummaryTick(
        config,
        cloudflareClient as unknown as any,
        new Date("2026-04-25T09:38:00.000Z"),
        generateSummary
      )
    ).resolves.toBeUndefined();

    expect(cloudflareClient.prepareSummaryJob).toHaveBeenCalledWith("afternoon", "2026-04-25T07:00:00.000Z");
    expect(cloudflareClient.completeSummaryJob).toHaveBeenCalled();
  });
});
