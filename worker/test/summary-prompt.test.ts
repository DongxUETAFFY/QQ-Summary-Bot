import { describe, expect, test } from "vitest";
import { buildSummaryPrompt } from "../src/lib/summary";

describe("buildSummaryPrompt", () => {
  test("uses readable Chinese instructions and includes extension fields in the schema", () => {
    const prompt = buildSummaryPrompt([
      {
        sender_name: "Alice",
        content_text: "最近大家一直在聊 harness、agentic workflow 和 MCP。",
        sent_at: "2026-04-23T09:01:00+08:00"
      }
    ]);

    expect(prompt).toContain("你是一个知识型 QQ 群的学习日报助手。");
    expect(prompt).toContain("明确提出但群里没答完的问题");
    expect(prompt).toContain("半成型想法");
    expect(prompt).toContain("以下是群聊记录：");
    expect(prompt).toContain("termExplanations");
    expect(prompt).toContain("supplementalAnswers");
    expect(prompt).toContain("proposalSuggestions");
    expect(prompt).toContain("Alice");
    expect(prompt).not.toMatch(/\u6d63\u72b3\u69f3/);
  });

  test("prioritizes frontier engineering signals even when they appear only once", () => {
    const prompt = buildSummaryPrompt([
      {
        sender_name: "Bob",
        content_text: "可以试试 SDD + TDD + DDD，让 agent 写代码更可控。",
        sent_at: "2026-04-23T20:01:00+08:00"
      }
    ]);

    expect(prompt).toContain("前沿工程");
    expect(prompt).toContain("只出现一次");
    expect(prompt).toContain("SDD");
    expect(prompt).toContain("TDD");
    expect(prompt).toContain("DDD");
    expect(prompt).toContain("termExplanations");
    expect(prompt).toContain("proposalSuggestions");
  });
});
