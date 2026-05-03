import { afterEach, describe, expect, test, vi } from "vitest";
import { CloudflareClient } from "../src/cloudflare-client.js";
import type { ServerConfig } from "../src/types.js";

const config = {
  workerBaseUrl: "https://worker.example.com",
  agentToken: "token"
} as ServerConfig;

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("CloudflareClient", () => {
  test("times out stalled group reply requests so NapCat can send a fallback", async () => {
    vi.useFakeTimers();
    let abortCount = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn((_input: RequestInfo | URL, init?: RequestInit) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => {
            abortCount += 1;
            reject(new DOMException("Aborted", "AbortError"));
          });
        })
      )
    );

    const pending = new CloudflareClient(config).getGroupReply({
      group_id: "1034714395",
      message_id: "mid-timeout",
      user_id: "42",
      user_name: "Alice",
      prompt: "解释一下 RAG",
      mode: "text"
    });

    const expectation = expect(pending).rejects.toThrow("Group reply request timed out");
    await vi.advanceTimersByTimeAsync(18_001);
    await expectation;
    expect(abortCount).toBe(1);
  });
});
