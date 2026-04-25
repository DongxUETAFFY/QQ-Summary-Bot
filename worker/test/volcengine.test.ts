import { afterEach, describe, expect, test, vi } from "vitest";
import {
  createPlainTextVolcengineResponse,
  createStructuredVolcengineResponse,
  extractChatCompletionContent,
  requestVolcengine
} from "../src/lib/volcengine";
import type { Env } from "../src/types";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("extractChatCompletionContent", () => {
  test("returns the first assistant message content", () => {
    const content = extractChatCompletionContent({
      choices: [
        {
          message: {
            content: "Hello from GLM"
          }
        }
      ]
    });

    expect(content).toBe("Hello from GLM");
  });

  test("throws when the completion payload does not contain text", () => {
    expect(() => extractChatCompletionContent({ choices: [] })).toThrow(
      "Volcengine response did not include content"
    );
  });

  test("times out stalled requests so summary jobs do not stay in processing forever", async () => {
    vi.useFakeTimers();
    vi.stubGlobal(
      "fetch",
      vi.fn((_input: RequestInfo | URL, init?: RequestInit) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => {
            reject(new DOMException("Aborted", "AbortError"));
          });
        })
      )
    );

    const pending = requestVolcengine(
      {
        VOLCENGINE_API_KEY: "test-key",
        VOLCENGINE_MODEL: "GLM-5.1",
        VOLCENGINE_BASE_URL: "https://example.com/api/coding/v3"
      } as Env,
      "hello",
      10
    );
    const expectation = expect(pending).rejects.toThrow("Volcengine request timed out");

    await vi.advanceTimersByTimeAsync(20);
    await expectation;
  });

  test("normalizes worker-style timeout reasons into a readable timeout error", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject("timeout")));

    await expect(
      requestVolcengine(
        {
          VOLCENGINE_API_KEY: "test-key",
          VOLCENGINE_MODEL: "GLM-5.1",
          VOLCENGINE_BASE_URL: "https://example.com/api/coding/v3"
        } as Env,
        "hello"
      )
    ).rejects.toThrow("Volcengine request timed out");
  });

  test("appends output instructions for structured and plain text requests", async () => {
    const requests: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
        const body = JSON.parse(String(init?.body)) as { messages: Array<{ content: string }> };
        requests.push(body.messages[0]?.content || "");
        return new Response(JSON.stringify({ choices: [{ message: { content: "ok" } }] }));
      })
    );

    const env = {
      VOLCENGINE_API_KEY: "test-key",
      VOLCENGINE_MODEL: "GLM-5.1",
      VOLCENGINE_BASE_URL: "https://example.com/api/coding/v3"
    } as Env;

    await createStructuredVolcengineResponse(env, "prompt");
    await createPlainTextVolcengineResponse(env, "prompt");

    expect(requests[0]).toContain("prompt");
    expect(requests[0]).toContain("JSON");
    expect(requests[1]).toContain("prompt");
    expect(requests[1]).toContain("JSON");
  });

  test("uses a dedicated chat model and output cap for plain text replies when configured", async () => {
    let requestBody: { model?: string; max_tokens?: number } | null = null;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
        requestBody = JSON.parse(String(init?.body)) as { model?: string; max_tokens?: number };
        return new Response(JSON.stringify({ choices: [{ message: { content: "ok" } }] }));
      })
    );

    await createPlainTextVolcengineResponse(
      {
        VOLCENGINE_API_KEY: "test-key",
        VOLCENGINE_MODEL: "summary-model",
        VOLCENGINE_CHAT_MODEL: "chat-fast-model",
        VOLCENGINE_BASE_URL: "https://example.com/api/coding/v3"
      } as Env,
      "prompt"
    );

    expect(requestBody).toMatchObject({
      model: "chat-fast-model",
      max_tokens: 700
    });
  });

  test("allows extra time for plain text chat replies before timing out", async () => {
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

    const pending = createPlainTextVolcengineResponse(
      {
        VOLCENGINE_API_KEY: "test-key",
        VOLCENGINE_MODEL: "GLM-5.1",
        VOLCENGINE_BASE_URL: "https://example.com/api/coding/v3"
      } as Env,
      "hello"
    );

    await vi.advanceTimersByTimeAsync(20_001);
    expect(abortCount).toBe(0);

    const expectation = expect(pending).rejects.toThrow("Volcengine request timed out");
    await vi.advanceTimersByTimeAsync(25_000);
    await expectation;
    expect(abortCount).toBe(1);
  });
});
