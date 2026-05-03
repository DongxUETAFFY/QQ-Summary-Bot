import { json } from "../lib/auth";
import { getRecentChatTurns, saveChatTurn } from "../lib/db";
import { buildStatelessGroupReply, CHAT_HISTORY_LIMIT, generateContextualGroupReply } from "../lib/chat";
import type { Env, GroupChatPayload } from "../types";

function runAfterResponse(task: Promise<unknown>, ctx?: ExecutionContext): void {
  const guarded = task.catch((error) => {
    console.warn("chat_turn_save_failed", String(error));
  });

  if (ctx) {
    ctx.waitUntil(guarded);
    return;
  }

  void guarded;
}

export async function handleGroupChat(request: Request, env: Env, ctx?: ExecutionContext): Promise<Response> {
  const payload = (await request.json()) as Partial<GroupChatPayload>;

  if (!payload.group_id || !payload.message_id || !payload.user_id || !payload.user_name || !payload.prompt) {
    return json({ error: "missing_fields" }, 400);
  }

  const typedPayload = payload as GroupChatPayload;
  const statelessReply = buildStatelessGroupReply(env, typedPayload);
  const reply = statelessReply ?? await generateContextualGroupReply(
      env,
      typedPayload,
      await getRecentChatTurns(env.DB, typedPayload.group_id, typedPayload.user_id, CHAT_HISTORY_LIMIT)
    );
  runAfterResponse(saveChatTurn(env.DB, { ...typedPayload, reply }), ctx);
  return json({ reply });
}
