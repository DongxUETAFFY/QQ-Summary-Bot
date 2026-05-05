import { getVolcengineBaseUrl } from "../config";
import type { Env } from "../types";

interface VolcengineChatCompletionResponse {
  choices?: Array<{
    message?: {
      content?: string;
    };
  }>;
}

const DEFAULT_TIMEOUT_MS = 20_000;
const PLAIN_TEXT_TIMEOUT_MS = 12_000;
const PLAIN_TEXT_MAX_TOKENS = 360;

interface VolcengineRequestOptions {
  model?: string;
  maxTokens?: number;
}

export function extractChatCompletionContent(payload: VolcengineChatCompletionResponse): string {
  const content = payload.choices?.[0]?.message?.content?.trim();
  if (!content) {
    throw new Error("Volcengine response did not include content");
  }

  return content;
}

function isAbortTimeoutError(error: unknown): boolean {
  if (error === "timeout") {
    return true;
  }

  return error instanceof Error && error.name === "AbortError";
}

export async function requestVolcengine(
  env: Env,
  prompt: string,
  timeoutMs = DEFAULT_TIMEOUT_MS,
  options: VolcengineRequestOptions = {}
): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort("timeout"), timeoutMs);
  const body: Record<string, unknown> = {
    model: options.model || env.VOLCENGINE_MODEL,
    messages: [
      {
        role: "user",
        content: prompt
      }
    ]
  };

  if (options.maxTokens) {
    body.max_tokens = options.maxTokens;
  }

  let response: Response;
  try {
    response = await fetch(`${getVolcengineBaseUrl(env)}/chat/completions`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${env.VOLCENGINE_API_KEY}`
      },
      body: JSON.stringify(body),
      signal: controller.signal
    });
  } catch (error) {
    if (isAbortTimeoutError(error)) {
      throw new Error("Volcengine request timed out");
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`Volcengine request failed: ${response.status} ${body}`);
  }

  const data = (await response.json()) as VolcengineChatCompletionResponse;
  return extractChatCompletionContent(data);
}

export async function createStructuredVolcengineResponse(env: Env, prompt: string): Promise<string> {
  return requestVolcengine(
    env,
    `${prompt}\n\nReturn valid JSON only. Do not include markdown, code fences, or extra commentary.`
  );
}

export async function createPlainTextVolcengineResponse(env: Env, prompt: string): Promise<string> {
  const chatModel = env.VOLCENGINE_CHAT_MODEL?.trim() || env.VOLCENGINE_MODEL;
  return requestVolcengine(
    env,
    `${prompt}\n\nReply with plain natural-language text only. Do not return JSON, markdown code fences, or key-value wrappers.`,
    PLAIN_TEXT_TIMEOUT_MS,
    {
      model: chatModel,
      maxTokens: PLAIN_TEXT_MAX_TOKENS
    }
  );
}
