import { json } from "../lib/auth";
import { insertRawMessage } from "../lib/db";
import type { Env, IngestMessagePayload } from "../types";

export async function handleIngest(request: Request, env: Env): Promise<Response> {
  const payload = (await request.json()) as Partial<IngestMessagePayload>;

  const requiredKeys: Array<keyof IngestMessagePayload> = [
    "group_id",
    "group_name",
    "message_id",
    "user_id",
    "user_name",
    "text",
    "raw_event",
    "sent_at"
  ];

  for (const key of requiredKeys) {
    if (payload[key] === undefined || payload[key] === null || payload[key] === "") {
      return json({ error: `missing_${key}` }, 400);
    }
  }

  await insertRawMessage(env.DB, payload as IngestMessagePayload);
  return json({ ok: true });
}

