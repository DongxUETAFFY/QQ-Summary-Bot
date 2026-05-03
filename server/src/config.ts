import path from "node:path";
import type { ServerConfig } from "./types.js";

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing ${name}`);
  }
  return value;
}

function parseIdSet(value: string | undefined): Set<string> {
  return new Set(
    (value || "")
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean)
  );
}

export function loadConfig(): ServerConfig {
  return {
    port: Number(process.env.PORT || 3100),
    workerBaseUrl: requireEnv("WORKER_BASE_URL").replace(/\/$/, ""),
    agentToken: requireEnv("AGENT_TOKEN"),
    monitoredGroupId: requireEnv("MONITORED_GROUP_ID"),
    recipientQQ: requireEnv("RECIPIENT_QQ"),
    napCatBaseUrl: requireEnv("NAPCAT_BASE_URL").replace(/\/$/, ""),
    napCatAccessToken: process.env.NAPCAT_ACCESS_TOKEN,
    pollIntervalMs: Number(process.env.POLL_INTERVAL_MS || 60000),
    downloadDir: process.env.DOWNLOAD_DIR || path.join(process.cwd(), "tmp"),
    botQQ: process.env.BOT_QQ || "3576464946",
    volcengineApiKey: process.env.VOLCENGINE_API_KEY,
    volcengineModel: process.env.VOLCENGINE_MODEL,
    volcengineBaseUrl: (process.env.VOLCENGINE_BASE_URL || "https://api.deepseek.com").replace(
      /\/$/,
      ""
    ),
    summaryCheckIntervalMs: Number(process.env.SUMMARY_CHECK_INTERVAL_MS || 30000),
    priorityMemberIds: parseIdSet(process.env.PRIORITY_MEMBER_IDS)
  };
}
