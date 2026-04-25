import { describe, expect, it, vi } from "vitest";
import { CHAT_BUSY_FALLBACK_MESSAGE, handleGroupChatCommand } from "../src/chat-command-handler.js";
import type { GroupChatCommandPayload } from "../src/types.js";

const basePayload: GroupChatCommandPayload = {
  group_id: "1034714395",
  message_id: "msg-1",
  user_id: "1572402422",
  user_name: "纯",
  prompt: "说话",
  mode: "text"
};

describe("handleGroupChatCommand", () => {
  it("sends the generated text reply back to the group", async () => {
    const getGroupReply = vi.fn(async () => "你好，我在。");
    const sendGroupText = vi.fn(async () => undefined);

    await handleGroupChatCommand(basePayload, {
      cloudflareClient: { getGroupReply },
      napcatClient: { sendGroupText }
    });

    expect(getGroupReply).toHaveBeenCalledWith(basePayload);
    expect(sendGroupText).toHaveBeenCalledWith(basePayload.group_id, "你好，我在。");
  });

  it("falls back to a busy message when chat reply generation fails", async () => {
    const sendGroupText = vi.fn(async () => undefined);

    await handleGroupChatCommand(basePayload, {
      cloudflareClient: {
        getGroupReply: vi.fn(async () => {
          throw new Error("worker unavailable");
        })
      },
      napcatClient: {
        sendGroupText
      }
    });

    expect(sendGroupText).toHaveBeenCalledWith(basePayload.group_id, CHAT_BUSY_FALLBACK_MESSAGE);
  });

  it("falls back to a busy message when sending the normal group reply fails", async () => {
    const sendGroupText = vi
      .fn<(...args: [string, string]) => Promise<void>>()
      .mockRejectedValueOnce(new Error("napcat offline"))
      .mockResolvedValueOnce(undefined);

    await handleGroupChatCommand(basePayload, {
      cloudflareClient: {
        getGroupReply: vi.fn(async () => "你好，我在。")
      },
      napcatClient: {
        sendGroupText
      }
    });

    expect(sendGroupText).toHaveBeenNthCalledWith(1, basePayload.group_id, "你好，我在。");
    expect(sendGroupText).toHaveBeenNthCalledWith(2, basePayload.group_id, CHAT_BUSY_FALLBACK_MESSAGE);
  });
});
