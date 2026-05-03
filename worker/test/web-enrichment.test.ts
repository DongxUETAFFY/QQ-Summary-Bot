import { describe, expect, test } from "vitest";
import { buildSearchPlan, buildWebEnrichmentTopics, rankSearchResults } from "../src/lib/web-enrichment";
import type { SummaryResult } from "../src/types";

const summary: SummaryResult = {
  learningOverview: "主要围绕 RAG、MCP 和最新模型发布展开。",
  topTakeaways: [
    "RAG 系统设计要把召回、重排和生成解耦。",
    "MCP 正在成为工具互操作的重要协议。"
  ],
  coreThemes: [
    {
      title: "RAG",
      focus: "讨论召回与重排协作",
      viewpoints: ["先保证覆盖率，再谈答案质量。"],
      conclusion: "应该把检索链路单独优化。"
    },
    {
      title: "MCP",
      focus: "讨论工具接入协议",
      viewpoints: ["统一工具协议能降低接入成本。"],
      conclusion: "值得持续关注。"
    }
  ],
  deepening: "最近讨论集中在代理工具链和最新模型能力。",
  openQuestions: ["MCP 的生态会怎样发展？"],
  smallTalkNote: "少量闲聊已略去。",
  supplementalAnswers: [
    {
      question: "怎么写 spec？",
      answer: "先写目标、边界、数据流，再落到任务拆解。"
    }
  ],
  proposalSuggestions: [
    {
      idea: "准备搞 sdd + 多 agent 交叉 + 测试自验证",
      challenge: "实践部分还缺一套稳定的执行顺序。",
      recommendation: "先从单 agent 闭环做起，再逐步引入多 agent 分工。",
      nextSteps: ["定义最小 demo", "补验证清单"]
    }
  ],
  termExplanations: [
    {
      term: "Agentic Workflow",
      definition: "由模型驱动的多步骤工作流。",
      contextMeaning: "这里指让模型能调用工具并推进任务的流程。",
      whyItMatters: "会影响复杂任务的完成质量。",
      distinction: "区别于单轮问答。",
      example: "先检索，再规划，再执行。"
    }
  ],
  priorityMemberInsights: [
    {
      memberId: "879600610",
      memberName: "PriorityAlice",
      originalSignal: "MCP 工具注册应该先定义能力边界。",
      restatement: "工具接入前要先明确可调用能力与限制。",
      generalization: "MCP tool capability boundary design",
      extensionQuestions: ["MCP 工具权限边界怎么设计？"]
    }
  ]
};

describe("buildWebEnrichmentTopics", () => {
  test("collects high-value topics from summary, supplemental answers, and proposal suggestions", () => {
    const topics = buildWebEnrichmentTopics(summary);

    expect(topics).toContain("RAG");
    expect(topics).toContain("MCP");
    expect(topics).toContain("Agentic Workflow");
    expect(topics.some((item) => item.includes("怎么写 spec"))).toBe(true);
    expect(topics.some((item) => item.includes("多 agent"))).toBe(true);
    expect(topics).toContain("MCP tool capability boundary design");
    expect(topics.some((item) => item.includes("权限边界"))).toBe(true);
    expect(topics.length).toBeLessThanOrEqual(10);
    expect(new Set(topics).size).toBe(topics.length);
  });
});

describe("buildSearchPlan", () => {
  test("uses paper-oriented sources for paper-like topics", () => {
    const plan = buildSearchPlan("RAG paper");

    expect(plan.includeDomains).toContain("arxiv.org");
    expect(plan.includeDomains).toContain("openreview.net");
    expect(plan.query).toContain("论文");
  });

  test("uses official vendor domains for company and product topics", () => {
    const plan = buildSearchPlan("OpenAI Agents SDK");

    expect(plan.includeDomains).toContain("openai.com");
    expect(plan.includeDomains).toContain("platform.openai.com");
    expect(plan.query).toContain("official");
  });
});

describe("rankSearchResults", () => {
  test("prioritizes official sources over generic community mirrors", () => {
    const ranked = rankSearchResults(
      [
        {
          title: "CSDN mirror",
          url: "https://blog.csdn.net/example",
          snippet: "community repost"
        },
        {
          title: "Official MCP docs",
          url: "https://modelcontextprotocol.io/introduction",
          snippet: "official protocol docs"
        }
      ],
      buildSearchPlan("MCP")
    );

    expect(ranked[0]?.url).toBe("https://modelcontextprotocol.io/introduction");
  });
});
