import { describe, expect, test } from "vitest";
import { createDeliveryTask, getMessagesForWindow, getPendingSummaryJobs } from "../src/lib/db";

function createSqlCaptureDb() {
  const captured = {
    sql: "",
    binds: [] as unknown[],
    statements: [] as string[]
  };

  const db = {
    prepare(sql: string) {
      captured.sql = sql;
      captured.statements.push(sql);
      return {
        bind(...values: unknown[]) {
          captured.binds = values;
          return this;
        },
        async run() {
          return {};
        },
        async all() {
          return { results: [] };
        },
        async first() {
          return null;
        }
      };
    }
  } as unknown as D1Database;

  return { db, captured };
}

describe("summary job db queries", () => {
  test("reclaims stale processing summary jobs for retry", async () => {
    const { db, captured } = createSqlCaptureDb();

    await getPendingSummaryJobs(db);

    expect(captured.sql).toContain("status = 'pending'");
    expect(captured.sql).toContain("status = 'processing'");
    expect(captured.sql).toContain("updated_at");
    expect(captured.binds).toHaveLength(1);
  });

  test("selects sender ids for server-side priority member weighting", async () => {
    const { db, captured } = createSqlCaptureDb();

    await getMessagesForWindow(db, "1034714395", "2026-04-23T00:00:00+08:00", "2026-04-23T14:59:59+08:00");

    expect(captured.sql).toContain("rm.sender_id");
    expect(captured.sql).toContain("rm.sender_name");
    expect(captured.binds).toEqual(["1034714395", "2026-04-23T00:00:00+08:00", "2026-04-23T14:59:59+08:00"]);
  });

  test("creates delivery tasks idempotently for a summary recipient", async () => {
    const { db, captured } = createSqlCaptureDb();

    await createDeliveryTask(db, 20, "1572402422", "digest");

    expect(captured.sql).toContain("INSERT OR IGNORE INTO delivery_tasks");
    expect(captured.sql).toContain("summary_job_id");
    expect(captured.sql).toContain("recipient_qq");
    expect(captured.binds).toEqual([20, "1572402422", "digest"]);
  });
});
