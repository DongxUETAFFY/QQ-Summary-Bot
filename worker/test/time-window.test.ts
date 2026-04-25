import { describe, expect, test } from "vitest";
import { getWindowForJob, inferScheduledJobType } from "../src/lib/time-window";

describe("time window helpers", () => {
  test("builds the afternoon summary window in Asia/Shanghai", () => {
    const date = new Date("2026-04-23T07:00:00.000Z");
    const window = getWindowForJob(date, "afternoon");
    expect(window.windowStart).toBe("2026-04-23T00:00:00+08:00");
    expect(window.windowEnd).toBe("2026-04-23T14:59:59+08:00");
  });

  test("builds the night summary window in Asia/Shanghai", () => {
    const date = new Date("2026-04-23T15:59:00.000Z");
    const window = getWindowForJob(date, "night");
    expect(window.windowStart).toBe("2026-04-23T15:00:00+08:00");
    expect(window.windowEnd).toBe("2026-04-23T23:58:59+08:00");
  });

  test("infers the scheduled job type from Shanghai local time", () => {
    expect(inferScheduledJobType(new Date("2026-04-23T07:00:00.000Z"))).toBe("afternoon");
    expect(inferScheduledJobType(new Date("2026-04-23T15:59:00.000Z"))).toBe("night");
  });
});

