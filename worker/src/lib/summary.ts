import { createStructuredVolcengineResponse } from "./volcengine";
import type { Env, SummaryResult } from "../types";

export function buildSummaryPrompt(messages: Array<{ sender_name: string; content_text: string; sent_at: string }>): string {
  const transcript = messages
    .map((message) => `[${message.sent_at}] ${message.sender_name}: ${message.content_text}`)
    .join("\n");

  return [
    "你是一个知识型 QQ 群的学习日报助手。",
    "任务目标：提取学习价值最高的内容，淡化闲聊，并输出结构化 JSON。",
    "高优先级：前沿工程、AI agent、软件架构、产品方法论、工作流方法、工程实践范式。",
    "如果一条消息只出现一次但包含高价值前沿信号，也必须优先提炼，不要因为上下文里闲聊更多就忽略它。",
    "例如 SDD、TDD、DDD、agentic coding workflow、MCP、RAG、eval、harness、context engineering、AI-native repo、人机协作模式，都应进入核心主题、要点、术语解释或建议方案。",
    "如果群友简短提到 SDD + TDD + DDD 这类组合，要解释它们的关系、适用场景、落地步骤和可能误区。",
    "要求：",
    "1. 优先总结知识密度高、启发性强、概念性强、前沿性强的消息。",
    "2. 闲聊只用一句 smallTalkNote 带过，不要展开。",
    "3. 输出 3 条最值得记住的 topTakeaways。",
    "4. 输出若干核心主题，每个主题要有 focus、viewpoints、conclusion。",
    "5. 输出 deepening，对核心讨论做更深一层解释和启发。",
    "6. 输出 1 到 3 个值得继续追问的问题。",
    "7. 识别明确提出但群里没答完的问题，输出 supplementalAnswers，每项包含 question、answer。",
    "8. 识别半成型想法、求建议、求拆解的内容，输出 proposalSuggestions，每项包含 idea、challenge、recommendation、nextSteps。",
    "9. 识别前沿观点、术语、缩写和名词，输出 termExplanations，尤其关注 SDD、TDD、DDD、MCP、RAG、eval、harness、context engineering、agent workflow。",
    "10. 只返回 JSON，不要输出 Markdown。",
    "",
    "JSON schema:",
    '{"learningOverview":"string","topTakeaways":["string"],"coreThemes":[{"title":"string","focus":"string","viewpoints":["string"],"conclusion":"string"}],"deepening":"string","openQuestions":["string"],"smallTalkNote":"string","supplementalAnswers":[{"question":"string","answer":"string"}],"proposalSuggestions":[{"idea":"string","challenge":"string","recommendation":"string","nextSteps":["string"]}],"termExplanations":[{"term":"string","definition":"string","contextMeaning":"string","whyItMatters":"string","distinction":"string","example":"string"}],"priorityMemberInsights":[{"memberId":"string","memberName":"string","originalSignal":"string","restatement":"string","generalization":"string","extensionQuestions":["string"]}]}',
    "",
    "以下是群聊记录：",
    transcript
  ].join("\n");
}

export async function generateSummary(
  env: Env,
  messages: Array<{ sender_name: string; content_text: string; sent_at: string }>
): Promise<SummaryResult> {
  if (messages.length === 0) {
    return {
      learningOverview: "本时间段没有可供总结的学习型消息。",
      topTakeaways: ["本时间段没有形成足够的学习型讨论。"],
      coreThemes: [],
      deepening: "建议下一个时间窗口继续观察。",
      openQuestions: [],
      smallTalkNote: "本时间段没有可供总结的学习讨论。",
      supplementalAnswers: [],
      proposalSuggestions: [],
      termExplanations: [],
      priorityMemberInsights: []
    };
  }

  const content = await createStructuredVolcengineResponse(env, buildSummaryPrompt(messages));
  return JSON.parse(content) as SummaryResult;
}
