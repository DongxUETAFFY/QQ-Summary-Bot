import { describe, expect, test } from "vitest";
import { buildReportHtml } from "../src/lib/report";

describe("buildReportHtml", () => {
  test("renders readable Chinese labels and interpolates the window label", () => {
    const html = buildReportHtml("QQ群学习日报（00:00-14:59）", "2026-04-23 00:00-14:59", {
      learningOverview: "主要围绕 RAG 和上下文工程展开。",
      topTakeaways: ["RAG 召回和重排要分开设计。"],
      coreThemes: [
        {
          title: "RAG 设计",
          focus: "讨论检索质量",
          viewpoints: ["召回和重排要分层。"],
          conclusion: "先提升召回覆盖率，再做重排。"
        }
      ],
      deepening: "好的上下文工程依赖稳定的召回链路。",
      openQuestions: ["如何衡量重排收益？"],
      smallTalkNote: "有少量闲聊，已略去。",
      supplementalAnswers: [
        {
          question: "有没有最新的 harness 实践？",
          answer: "可以从 spec、任务拆解、验证闭环三部分组织实践。"
        }
      ],
      proposalSuggestions: [
        {
          idea: "准备搞 sdd + 多 agent 交叉 + 测试自验证",
          challenge: "实践部分还缺一套有顺序的落地结构。",
          recommendation: "先把单 agent 的 spec->plan->verify 跑顺，再扩展到多 agent 协作。",
          nextSteps: ["先定义最小可跑 demo", "补一份验收清单"]
        }
      ],
      termExplanations: [],
      priorityMemberInsights: [
        {
          memberId: "879600610",
          memberName: "PriorityAlice",
          originalSignal: "MCP 工具注册应该先做能力边界。",
          restatement: "先定义工具能做什么，再接入 agent。",
          generalization: "工具能力边界设计是 agent workflow 的前置条件。",
          extensionQuestions: ["如何验证工具权限边界？"]
        }
      ]
    });

    expect(html).toContain("时间范围：2026-04-23 00:00-14:59");
    expect(html).toContain("日报补充回答");
    expect(html).toContain("重点成员洞察");
    expect(html).toContain("PriorityAlice");
    expect(html).toContain("工具能力边界设计");
    expect(html).toContain("半成型想法的建议方案");
    expect(html).toContain("有没有最新的 harness 实践？");
    expect(html).toContain("准备搞 sdd + 多 agent 交叉 + 测试自验证");
    expect(html).not.toContain("?{escapeHtml(windowLabel)}");
    expect(html).not.toMatch(/\u93c3\u5815/);
  });

  test("renders web enrichment sections when provided", () => {
    const html = buildReportHtml("QQ群学习日报（00:00-14:59）", "2026-04-23 00:00-14:59", {
      learningOverview: "主要围绕 RAG 和上下文工程展开。",
      topTakeaways: ["RAG 召回和重排要分开设计。"],
      coreThemes: [],
      deepening: "好的上下文工程依赖稳定的召回链路。",
      openQuestions: ["如何衡量重排收益？"],
      smallTalkNote: "有少量闲聊，已略去。",
      supplementalAnswers: [],
      proposalSuggestions: [],
      termExplanations: [],
      priorityMemberInsights: [],
      webEnrichment: {
        relatedResources: [
          {
            topic: "RAG",
            summary: "官方资料补充了检索、重排与答案生成的职责边界。",
            sources: [{ title: "RAG overview", url: "https://example.com/rag-overview" }]
          }
        ],
        latestBackground: [
          {
            topic: "Model Context Protocol",
            summary: "近期官方生态在工具互操作方面继续扩展。",
            sources: [{ title: "MCP update", url: "https://example.com/mcp-update" }]
          }
        ],
        extendedReading: [{ title: "Building effective agents", url: "https://example.com/agents" }]
      }
    });

    expect(html).toContain("相关资料补充");
    expect(html).toContain("最新背景信息");
    expect(html).toContain("延伸阅读");
    expect(html).toContain("https://example.com/rag-overview");
    expect(html).toContain("https://example.com/mcp-update");
    expect(html).toContain("https://example.com/agents");
  });
});
