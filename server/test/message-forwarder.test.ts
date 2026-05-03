import { describe, expect, test } from "vitest";
import { buildChatCommandPayload, buildIngestPayload } from "../src/message-forwarder.js";
import type { ServerConfig } from "../src/types.js";

const config: ServerConfig = {
  port: 3100,
  workerBaseUrl: "https://worker.example.com",
  agentToken: "token",
  monitoredGroupId: "1034714395",
  recipientQQ: "1572402422",
  botQQ: "3576464946",
  napCatBaseUrl: "http://127.0.0.1:3001",
  pollIntervalMs: 60000,
  downloadDir: "./tmp",
  summaryCheckIntervalMs: 30000,
  priorityMemberIds: new Set()
};

describe("buildIngestPayload", () => {
  test("filters out events from non-target groups", () => {
    const payload = buildIngestPayload(
      {
        post_type: "message",
        message_type: "group",
        group_id: "999",
        raw_message: "ignored"
      },
      config
    );

    expect(payload).toBeNull();
  });

  test("builds a Cloudflare ingest payload for the monitored group", () => {
    const payload = buildIngestPayload(
      {
        post_type: "message",
        message_type: "group",
        group_id: "1034714395",
        message_id: "mid-1",
        user_id: "42",
        sender: {
          nickname: "Alice"
        },
        raw_message: "今天在讨论 agent workflow",
        time: 1776900000
      },
      config
    );

    expect(payload?.group_id).toBe("1034714395");
    expect(payload?.user_name).toBe("Alice");
    expect(payload?.text).toContain("agent workflow");
  });

  test("extracts /testseed commands for the monitored group", () => {
    const payload = buildChatCommandPayload(
      {
        post_type: "message",
        message_type: "group",
        group_id: "1034714395",
        message_id: "mid-2",
        user_id: "42",
        sender: {
          nickname: "Alice"
        },
        raw_message: "/testseed 用一句话解释什么是 RAG",
        time: 1776900000
      },
      config
    );

    expect(payload).toEqual({
      group_id: "1034714395",
      message_id: "mid-2",
      user_id: "42",
      user_name: "Alice",
      prompt: "用一句话解释什么是 RAG",
      mode: "text"
    });
  });

  test("extracts /testseedtaffy taffy text commands for the monitored group", () => {
    const payload = buildChatCommandPayload(
      {
        post_type: "message",
        message_type: "group",
        group_id: "1034714395",
        message_id: "mid-taffy-1",
        user_id: "42",
        sender: {
          nickname: "Alice"
        },
        raw_message: "/testseedtaffy 什么是 RAG",
        time: 1776900000
      },
      config
    );

    expect(payload).toEqual({
      group_id: "1034714395",
      message_id: "mid-taffy-1",
      user_id: "42",
      user_name: "Alice",
      prompt: "什么是 RAG",
      mode: "taffy_text"
    });
  });

  test("ignores the removed /testseedtaffyyy voice command", () => {
    const payload = buildChatCommandPayload(
      {
        post_type: "message",
        message_type: "group",
        group_id: "1034714395",
        message_id: "mid-voice-1",
        user_id: "42",
        sender: {
          nickname: "Alice"
        },
        raw_message: "/testseedtaffyyy 什么是 RAG",
        time: 1776900000
      },
      config
    );

    expect(payload).toBeNull();
  });

  test("extracts bot mention commands from CQ at raw messages", () => {
    const payload = buildChatCommandPayload(
      {
        post_type: "message",
        message_type: "group",
        group_id: "1034714395",
        message_id: "mid-at-1",
        user_id: "42",
        sender: {
          nickname: "Alice"
        },
        raw_message: "[CQ:at,qq=3576464946] 解释一下 RAG",
        time: 1776900000
      },
      config
    );

    expect(payload).toEqual({
      group_id: "1034714395",
      message_id: "mid-at-1",
      user_id: "42",
      user_name: "Alice",
      prompt: "解释一下 RAG",
      mode: "text"
    });
  });

  test("extracts bot mention commands when CQ at has extra metadata", () => {
    const payload = buildChatCommandPayload(
      {
        post_type: "message",
        message_type: "group",
        group_id: "1034714395",
        message_id: "mid-at-extra",
        user_id: "42",
        sender: {
          nickname: "Alice"
        },
        raw_message: "[CQ:at,qq=3576464946,name=testseed] explain RAG",
        time: 1776900000
      },
      config
    );

    expect(payload).toEqual({
      group_id: "1034714395",
      message_id: "mid-at-extra",
      user_id: "42",
      user_name: "Alice",
      prompt: "explain RAG",
      mode: "text"
    });
  });

  test("responds to a bare bot mention with a default prompt", () => {
    const payload = buildChatCommandPayload(
      {
        post_type: "message",
        message_type: "group",
        group_id: "1034714395",
        message_id: "mid-at-empty",
        user_id: "42",
        sender: {
          nickname: "Alice"
        },
        raw_message: "[CQ:at,qq=3576464946]",
        time: 1776900000
      },
      config
    );

    expect(payload).toEqual({
      group_id: "1034714395",
      message_id: "mid-at-empty",
      user_id: "42",
      user_name: "Alice",
      prompt: "请简单介绍你能帮忙做什么，并提示大家可以直接在 @ 后面提问。",
      mode: "text"
    });
  });

  test("extracts bot mention commands from OneBot message segments", () => {
    const payload = buildChatCommandPayload(
      {
        post_type: "message",
        message_type: "group",
        group_id: "1034714395",
        message_id: "mid-at-2",
        user_id: "42",
        sender: {
          nickname: "Alice"
        },
        raw_message: "@然 解释一下 RAG",
        message: [
          { type: "at", data: { qq: "3576464946" } },
          { type: "text", data: { text: " 解释一下 RAG" } }
        ],
        time: 1776900000
      },
      config
    );

    expect(payload?.prompt).toBe("解释一下 RAG");
    expect(payload?.mode).toBe("text");
  });

  test("ignores non-command group messages", () => {
    const payload = buildChatCommandPayload(
      {
        post_type: "message",
        message_type: "group",
        group_id: "1034714395",
        message_id: "mid-3",
        user_id: "42",
        sender: {
          nickname: "Alice"
        },
        raw_message: "这不是命令",
        time: 1776900000
      },
      config
    );

    expect(payload).toBeNull();
  });
});
