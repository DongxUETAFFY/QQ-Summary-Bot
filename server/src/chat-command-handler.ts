import type { GroupChatCommandPayload } from "./types.js";

export const CHAT_BUSY_FALLBACK_MESSAGE = "我现在有点忙，请稍后再试";

interface GroupReplyClient {
  getGroupReply(payload: GroupChatCommandPayload): Promise<string>;
}

interface GroupMessageClient {
  sendGroupText(groupId: string, message: string): Promise<void>;
}

export async function handleGroupChatCommand(
  commandPayload: GroupChatCommandPayload,
  deps: {
    cloudflareClient: GroupReplyClient;
    napcatClient: GroupMessageClient;
  }
): Promise<void> {
  try {
    const reply = await deps.cloudflareClient.getGroupReply(commandPayload);
    await deps.napcatClient.sendGroupText(commandPayload.group_id, reply);
  } catch (error) {
    console.error("group chat command failed", {
      groupId: commandPayload.group_id,
      messageId: commandPayload.message_id,
      mode: commandPayload.mode,
      userId: commandPayload.user_id,
      error
    });

    try {
      await deps.napcatClient.sendGroupText(commandPayload.group_id, CHAT_BUSY_FALLBACK_MESSAGE);
    } catch (fallbackError) {
      console.error("group chat fallback failed", {
        groupId: commandPayload.group_id,
        messageId: commandPayload.message_id,
        mode: commandPayload.mode,
        userId: commandPayload.user_id,
        error: fallbackError
      });
    }
  }
}
