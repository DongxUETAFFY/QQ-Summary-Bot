import { request as httpsRequest } from "node:https";
import type { ServerConfig } from "./types.js";

const SUMMARY_TIMEOUT_MS = 5 * 60 * 1000;

type SummaryVolcengineConfig = Pick<ServerConfig, "volcengineApiKey" | "volcengineBaseUrl" | "volcengineModel">;

function buildChatCompletionsUrl(baseUrl: string): URL {
  return new URL("chat/completions", `${baseUrl.replace(/\/+$/, "")}/`);
}

export async function requestSummaryCompletion(
  config: SummaryVolcengineConfig,
  prompt: string
): Promise<string> {
  if (!config.volcengineApiKey || !config.volcengineModel) {
    throw new Error("Missing VOLCENGINE_API_KEY or VOLCENGINE_MODEL in sync-agent environment");
  }

  const requestBody = JSON.stringify({
    model: config.volcengineModel,
    messages: [
      {
        role: "user",
        content: prompt
      }
    ]
  });

  return await new Promise<string>((resolve, reject) => {
    const timer = setTimeout(() => {
      request.destroy(new Error("Volcengine summary request timed out"));
    }, SUMMARY_TIMEOUT_MS);

    const request = httpsRequest(
      buildChatCompletionsUrl(config.volcengineBaseUrl),
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${config.volcengineApiKey}`,
          "content-length": Buffer.byteLength(requestBody)
        }
      },
      (response) => {
        const chunks: Buffer[] = [];

        response.on("data", (chunk) => {
          chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
        });

        response.on("end", () => {
          clearTimeout(timer);
          const payloadText = Buffer.concat(chunks).toString("utf8");
          const statusCode = response.statusCode ?? 500;

          if (statusCode < 200 || statusCode >= 300) {
            reject(new Error(`Volcengine summary request failed: ${statusCode} ${payloadText}`));
            return;
          }

          let payload: { choices?: Array<{ message?: { content?: string } }> };
          try {
            payload = JSON.parse(payloadText) as { choices?: Array<{ message?: { content?: string } }> };
          } catch (error) {
            reject(new Error(`Volcengine summary response was not valid JSON: ${error instanceof Error ? error.message : String(error)}`));
            return;
          }

          const content = payload.choices?.[0]?.message?.content?.trim();
          if (!content) {
            reject(new Error("Volcengine summary response did not include content"));
            return;
          }

          resolve(content);
        });
      }
    );

    request.on("error", (error) => {
      clearTimeout(timer);
      reject(error);
    });

    request.write(requestBody);
    request.end();
  });
}
