import { handleGroupChatCommand } from "./chat-command-handler.js";
import { buildChatCommandPayload, buildIngestPayload } from "./message-forwarder.js";
import type { GroupChatCommandPayload, NapCatGroupEvent, ServerConfig } from "./types.js";

interface EventCloudflareClient {
  ingestMessage(payload: {
    group_id: string;
    group_name: string;
    message_id: string;
    user_id: string;
    user_name: string;
    text: string;
    raw_event: unknown;
    sent_at: string;
  }): Promise<void>;
  getGroupReply(payload: GroupChatCommandPayload): Promise<string>;
}

interface EventNapCatClient {
  sendGroupText(groupId: string, message: string): Promise<void>;
}

interface HandleNapcatGroupEventDeps {
  cloudflareClient: EventCloudflareClient;
  napcatClient: EventNapCatClient;
}

function logBackgroundFailure(label: string, error: unknown, context: Record<string, unknown>): void {
  console.error(label, {
    ...context,
    error
  });
}

export async function handleNapcatGroupEvent(
  event: NapCatGroupEvent,
  config: ServerConfig,
  deps: HandleNapcatGroupEventDeps
): Promise<{ ok: true }> {
  const commandPayload = buildChatCommandPayload(event, config);
  const ingestPayload = buildIngestPayload(event, config);
  if (ingestPayload && !commandPayload) {
    void deps.cloudflareClient.ingestMessage(ingestPayload).catch((error) => {
      logBackgroundFailure("message ingest failed", error, {
        groupId: ingestPayload.group_id,
        messageId: ingestPayload.message_id,
        userId: ingestPayload.user_id
      });
    });
  }

  if (commandPayload) {
    void handleGroupChatCommand(commandPayload, {
      cloudflareClient: deps.cloudflareClient,
      napcatClient: deps.napcatClient
    });
  }

  return { ok: true };
}
