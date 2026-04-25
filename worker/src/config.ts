import type { Env } from "./types";

export function getTimezone(env: Env): string {
  return env.TIMEZONE || "Asia/Shanghai";
}

export function getVolcengineBaseUrl(env: Env): string {
  return env.VOLCENGINE_BASE_URL || "https://ark.cn-beijing.volces.com/api/coding/v3";
}

export function getRecipientQQ(env: Env): string {
  if (!env.REPORT_RECIPIENT_QQ) {
    throw new Error("Missing REPORT_RECIPIENT_QQ");
  }
  return env.REPORT_RECIPIENT_QQ;
}

export function getTavilyApiKey(env: Env): string | null {
  return env.TAVILY_API_KEY?.trim() || null;
}
