import { afterEach, describe, expect, test, vi } from "vitest";

const ORIGINAL_ENV = { ...process.env };

afterEach(() => {
  process.env = { ...ORIGINAL_ENV };
  vi.resetModules();
});

function setRequiredEnv(): void {
  process.env.WORKER_BASE_URL = "https://worker.example.com";
  process.env.AGENT_TOKEN = "token";
  process.env.MONITORED_GROUP_ID = "1034714395";
  process.env.RECIPIENT_QQ = "1572402422";
  process.env.NAPCAT_BASE_URL = "http://127.0.0.1:3001";
}

describe("loadConfig", () => {
  test("parses priority member ids from comma-separated env", async () => {
    setRequiredEnv();
    process.env.PRIORITY_MEMBER_IDS = "879600610, 783208746,,280166146 ";

    const { loadConfig } = await import("../src/config.js");
    const config = loadConfig();

    expect(Array.from(config.priorityMemberIds)).toEqual(["879600610", "783208746", "280166146"]);
  });

  test("defaults priority member ids to an empty set", async () => {
    setRequiredEnv();
    delete process.env.PRIORITY_MEMBER_IDS;

    const { loadConfig } = await import("../src/config.js");
    const config = loadConfig();

    expect(config.priorityMemberIds.size).toBe(0);
  });
});
