import { describe, expect, test, vi } from "vitest";
import { handleDeliveryResult, handleGetPendingDeliveries } from "../src/routes/deliveries";
import type { Env } from "../src/types";

vi.mock("../src/lib/db", () => ({
  completeDeliveryTask: vi.fn(async () => undefined),
  failDeliveryTask: vi.fn(async () => undefined),
  getDeliveryPdfHtml: vi.fn(async () => null),
  getPendingDeliveries: vi.fn(async () => [
    {
      id: 1,
      summary_job_id: 10,
      recipient_qq: "1572402422",
      text_payload: "digest",
      status: "pending"
    }
  ]),
  markDeliveryAttempt: vi.fn(async () => undefined)
}));

const env = {
  DB: {} as D1Database,
  AGENT_TOKEN: "token",
  VOLCENGINE_API_KEY: "key",
  VOLCENGINE_MODEL: "model"
} as Env;

describe("delivery routes", () => {
  test("returns pending deliveries", async () => {
    const response = await handleGetPendingDeliveries(new Request("https://example.com"), env);
    const body = (await response.json()) as { tasks: Array<{ id: number }> };
    expect(body.tasks).toHaveLength(1);
    expect(body.tasks[0]?.id).toBe(1);
  });

  test("rejects incomplete delivery result payloads", async () => {
    const response = await handleDeliveryResult(
      new Request("https://example.com", {
        method: "POST",
        body: JSON.stringify({ success: true })
      }),
      env
    );

    expect(response.status).toBe(400);
  });
});

