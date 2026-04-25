import { describe, expect, test, vi } from "vitest";
import { handleManualRun } from "../src/routes/manual";
import type { Env } from "../src/types";

const { runSummaryJobMock } = vi.hoisted(() => ({
  runSummaryJobMock: vi.fn()
}));

vi.mock("../src/src-shared", () => ({
  runSummaryJob: runSummaryJobMock
}));

describe("handleManualRun", () => {
  test("queues summary work on the execution context instead of awaiting the full job", async () => {
    const waitUntil = vi.fn();
    const request = new Request("https://example.com/api/internal/run-summary", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        job_type: "afternoon",
        at: "2026-04-23T15:00:00+08:00"
      })
    });

    const response = await handleManualRun(request, {} as Env, { waitUntil } as unknown as ExecutionContext);
    const body = (await response.json()) as { ok: boolean; queued: boolean };

    expect(response.status).toBe(202);
    expect(body).toEqual({ ok: true, queued: true });
    expect(waitUntil).toHaveBeenCalledTimes(1);
    expect(runSummaryJobMock).toHaveBeenCalledWith(
      {} as Env,
      new Date("2026-04-23T15:00:00+08:00"),
      "afternoon"
    );
  });
});
