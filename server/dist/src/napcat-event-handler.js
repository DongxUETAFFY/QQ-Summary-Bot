import { handleGroupChatCommand } from "./chat-command-handler.js";
import { buildChatCommandPayload, buildIngestPayload } from "./message-forwarder.js";
function logBackgroundFailure(label, error, context) {
    console.error(label, {
        ...context,
        error
    });
}
export async function handleNapcatGroupEvent(event, config, deps) {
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
