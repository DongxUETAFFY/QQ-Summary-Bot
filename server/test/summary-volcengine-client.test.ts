import { EventEmitter } from "node:events";
import { beforeEach, describe, expect, test, vi } from "vitest";

const requestMock = vi.fn();

vi.mock("node:https", () => ({
  request: requestMock
}));

describe("summary volcengine client", () => {
  beforeEach(() => {
    requestMock.mockReset();
  });

  test("returns completion content from the https response body", async () => {
    requestMock.mockImplementation((_url, _options, callback) => {
      const response = new EventEmitter() as EventEmitter & { statusCode?: number };
      response.statusCode = 200;

      const request = {
        on: vi.fn().mockReturnThis(),
        setTimeout: vi.fn(),
        destroy: vi.fn(),
        write: vi.fn(),
        end: vi.fn(() => {
          callback(response);
          response.emit(
            "data",
            JSON.stringify({
              choices: [{ message: { content: "{\"learningOverview\":\"ok\"}" } }]
            })
          );
          response.emit("end");
        })
      };

      return request;
    });

    const { requestSummaryCompletion } = await import("../src/summary-volcengine-client.js");

    const result = await requestSummaryCompletion(
      {
        volcengineApiKey: "test-key",
        volcengineBaseUrl: "https://example.com/api/coding/v3",
        volcengineModel: "GLM-5.1"
      },
      "summarize this"
    );

    expect(result).toBe("{\"learningOverview\":\"ok\"}");
  });
});
