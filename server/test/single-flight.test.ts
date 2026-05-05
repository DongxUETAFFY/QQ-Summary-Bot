import { describe, expect, it, vi } from "vitest";
import { createSingleFlightRunner } from "../src/single-flight.js";

describe("createSingleFlightRunner", () => {
  it("skips overlapping invocations while a previous run is still in flight", async () => {
    let resolveTask: (() => void) | null = null;
    const task = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          resolveTask = resolve;
        })
    );
    const warn = vi.fn();
    const run = createSingleFlightRunner("delivery cycle", task, { warn } as Pick<Console, "warn">);

    const firstRun = run();
    await Promise.resolve();
    await run();

    expect(task).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledTimes(1);

    resolveTask?.();
    await firstRun;
  });

  it("allows the next invocation after the previous run finishes", async () => {
    const task = vi.fn(async () => undefined);
    const run = createSingleFlightRunner("summary tick", task, { warn: vi.fn() } as Pick<Console, "warn">);

    await run();
    await run();

    expect(task).toHaveBeenCalledTimes(2);
  });
});
