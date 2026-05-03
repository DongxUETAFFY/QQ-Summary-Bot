import { describe, expect, test, vi } from "vitest";
import { handleGroupChat } from "../src/routes/chat";
import type { Env } from "../src/types";

const chatMock = vi.hoisted(() => ({
  buildStatelessGroupReply: vi.fn(() => null as string | null),
  generateContextualGroupReply: vi.fn(async () => "这是测试回复")
}));

vi.mock("../src/lib/chat", () => ({
  CHAT_HISTORY_LIMIT: 5,
  buildStatelessGroupReply: chatMock.buildStatelessGroupReply,
  generateContextualGroupReply: chatMock.generateContextualGroupReply
}));

const dbMock = vi.hoisted(() => ({
  getRecentChatTurns: vi.fn(async () => []),
  saveChatTurn: vi.fn(async () => undefined)
}));

vi.mock("../src/lib/db", () => dbMock);

const env = {
  DB: {} as D1Database,
  AGENT_TOKEN: "token",
  VOLCENGINE_API_KEY: "key",
  VOLCENGINE_MODEL: "model",
  MONITORED_GROUP_ID: "1034714395"
} as Env;

function resetMocks(): void {
  dbMock.getRecentChatTurns.mockClear();
  dbMock.saveChatTurn.mockClear();
  chatMock.buildStatelessGroupReply.mockReset();
  chatMock.buildStatelessGroupReply.mockReturnValue(null);
  chatMock.generateContextualGroupReply.mockClear();
}

describe("handleGroupChat", () => {
  test("rejects incomplete payloads", async () => {
    resetMocks();
    const response = await handleGroupChat(
      new Request("https://example.com/api/internal/chat-command", {
        method: "POST",
        body: JSON.stringify({ group_id: "1034714395" })
      }),
      env
    );

    expect(response.status).toBe(400);
  });

  test("returns a generated reply for a valid command payload", async () => {
    resetMocks();
    const response = await handleGroupChat(
      new Request("https://example.com/api/internal/chat-command", {
        method: "POST",
        body: JSON.stringify({
          group_id: "1034714395",
          message_id: "mid-1",
          user_id: "42",
          user_name: "Alice",
          prompt: "解释一下 RAG"
        })
      }),
      env
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      reply: "这是测试回复"
    });
    expect(dbMock.getRecentChatTurns).toHaveBeenCalledWith(env.DB, "1034714395", "42", 5);
    expect(chatMock.generateContextualGroupReply).toHaveBeenCalled();
    expect(dbMock.saveChatTurn).toHaveBeenCalledWith(
      env.DB,
      expect.objectContaining({
        group_id: "1034714395",
        message_id: "mid-1",
        user_id: "42",
        user_name: "Alice",
        prompt: "解释一下 RAG",
        reply: "这是测试回复"
      })
    );
  });

  test("returns the reply even when saving chat history fails", async () => {
    resetMocks();
    dbMock.saveChatTurn.mockRejectedValueOnce(new Error("d1 unavailable"));
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => undefined);

    const response = await handleGroupChat(
      new Request("https://example.com/api/internal/chat-command", {
        method: "POST",
        body: JSON.stringify({
          group_id: "1034714395",
          message_id: "mid-save-fails",
          user_id: "42",
          user_name: "Alice",
          prompt: "解释一下 RAG"
        })
      }),
      env
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      reply: "这是测试回复"
    });
    expect(dbMock.saveChatTurn).toHaveBeenCalledWith(
      env.DB,
      expect.objectContaining({
        message_id: "mid-save-fails",
        reply: "这是测试回复"
      })
    );
    await Promise.resolve();
    expect(warnSpy).toHaveBeenCalledWith("chat_turn_save_failed", "Error: d1 unavailable");
  });

  test("returns stateless replies without loading chat history", async () => {
    resetMocks();
    chatMock.buildStatelessGroupReply.mockReturnValue("我当前配置的模型是 model。");

    const response = await handleGroupChat(
      new Request("https://example.com/api/internal/chat-command", {
        method: "POST",
        body: JSON.stringify({
          group_id: "1034714395",
          message_id: "mid-model",
          user_id: "42",
          user_name: "Alice",
          prompt: "你用的什么模型"
        })
      }),
      env
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      reply: "我当前配置的模型是 model。"
    });
    expect(dbMock.getRecentChatTurns).not.toHaveBeenCalled();
    expect(chatMock.generateContextualGroupReply).not.toHaveBeenCalled();
    expect(dbMock.saveChatTurn).toHaveBeenCalledWith(
      env.DB,
      expect.objectContaining({
        message_id: "mid-model",
        reply: "我当前配置的模型是 model。"
      })
    );
  });
});
