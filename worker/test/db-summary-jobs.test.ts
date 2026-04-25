import { describe, expect, test } from "vitest";
import { createDeliveryTask, getPendingSummaryJobs } from "../src/lib/db";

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

  test("creates delivery tasks idempotently for a summary recipient", async () => {
    const { db, captured } = createSqlCaptureDb();

    await createDeliveryTask(db, 20, "1572402422", "digest");

    expect(captured.sql).toContain("INSERT OR IGNORE INTO delivery_tasks");
    expect(captured.sql).toContain("summary_job_id");
    expect(captured.sql).toContain("recipient_qq");
    expect(captured.binds).toEqual([20, "1572402422", "digest"]);
  });
});
