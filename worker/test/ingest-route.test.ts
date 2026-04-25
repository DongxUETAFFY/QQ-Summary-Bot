import { describe, expect, test, vi } from "vitest";
import { handleIngest } from "../src/routes/ingest";
import type { Env } from "../src/types";

vi.mock("../src/lib/db", () => ({
  insertRawMessage: vi.fn(async () => undefined)
}));

const env = {
  DB: {} as D1Database,
  AGENT_TOKEN: "token",
  VOLCENGINE_API_KEY: "key",
  VOLCENGINE_MODEL: "model"
} as Env;

describe("handleIngest", () => {
  test("returns 400 when required fields are missing", async () => {
    const request = new Request("https://example.com/api/ingest/message", {
      method: "POST",
      body: JSON.stringify({
        group_id: "123"
      })
    });

    const response = await handleIngest(request, env);
    expect(response.status).toBe(400);
  });

  test("returns success for a valid message payload", async () => {
    const request = new Request("https://example.com/api/ingest/message", {
      method: "POST",
      body: JSON.stringify({
        group_id: "123",
        group_name: "Knowledge Group",
        message_id: "mid-1",
        user_id: "u1",
        user_name: "Alice",
        text: "hello",
        raw_event: { message: "hello" },
        sent_at: "2026-04-23T09:00:00+08:00"
      })
    });

    const response = await handleIngest(request, env);
    expect(response.status).toBe(200);
  });
});

