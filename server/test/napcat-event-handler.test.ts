import { describe, expect, test, vi } from "vitest";
import { handleNapcatGroupEvent } from "../src/napcat-event-handler.js";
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

describe("handleNapcatGroupEvent", () => {
  test("does not ingest bot command messages into the daily summary source", async () => {
    const ingestMessage = vi.fn(async () => undefined);
    const getGroupReply = vi.fn(async () => "RAG 是检索增强生成。");
    const sendGroupText = vi.fn(async () => undefined);

    await handleNapcatGroupEvent(
      {
        post_type: "message",
        message_type: "group",
        group_id: "1034714395",
        message_id: "mid-command",
        user_id: "42",
        sender: { nickname: "Alice" },
        raw_message: "/testseed 解释一下 RAG",
        time: 1776900000
      },
      config,
      {
        cloudflareClient: {
          ingestMessage,
          getGroupReply
        },
        napcatClient: {
          sendGroupText
        }
      }
    );

    expect(ingestMessage).not.toHaveBeenCalled();
    await vi.waitFor(() => {
      expect(sendGroupText).toHaveBeenCalledWith("1034714395", "RAG 是检索增强生成。");
    });
  });

  test("returns without waiting for slow chat generation", async () => {
    let resolveReply!: (value: string) => void;
    const replyStarted = vi.fn();
    const getGroupReply = vi.fn(
      () =>
        new Promise<string>((resolve) => {
          replyStarted();
          resolveReply = resolve;
        })
    );
    const sendGroupText = vi.fn(async () => undefined);

    const result = await handleNapcatGroupEvent(
      {
        post_type: "message",
        message_type: "group",
        group_id: "1034714395",
        message_id: "mid-1",
        user_id: "42",
        sender: { nickname: "Alice" },
        raw_message: "/testseed 解释一下 RAG",
        time: 1776900000
      },
      config,
      {
        cloudflareClient: {
          ingestMessage: vi.fn(async () => undefined),
          getGroupReply
        },
        napcatClient: {
          sendGroupText
        }
      }
    );

    expect(result).toEqual({ ok: true });
    expect(replyStarted).toHaveBeenCalledTimes(1);
    expect(sendGroupText).not.toHaveBeenCalled();

    resolveReply("RAG 是检索增强生成。");
    await vi.waitFor(() => {
      expect(sendGroupText).toHaveBeenCalledWith("1034714395", "RAG 是检索增强生成。");
    });
  });
});
