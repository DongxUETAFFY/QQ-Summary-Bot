import { describe, expect, test } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const workerDir = join(import.meta.dirname, "..");
const wranglerConfig = readFileSync(join(workerDir, "wrangler.jsonc"), "utf8");
const deliveryTaskMigration = readFileSync(join(workerDir, "schema", "003_delivery_task_idempotency.sql"), "utf8");

describe("wrangler D1 configuration", () => {
  test("points Wrangler migrations at worker/schema", () => {
    expect(wranglerConfig).toContain("\"migrations_dir\": \"./schema\"");
  });

  test("includes a delivery task idempotency migration", () => {
    expect(deliveryTaskMigration).toContain("DELETE FROM delivery_tasks");
    expect(deliveryTaskMigration).toContain("idx_delivery_tasks_summary_recipient");
  });
});
