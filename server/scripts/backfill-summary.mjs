import { loadConfig } from "../dist/src/config.js";
import { CloudflareClient } from "../dist/src/cloudflare-client.js";
import { runServerSummaryJob } from "../dist/src/summary-runner.js";

const [, , isoTimestamp, jobType] = process.argv;

if (!isoTimestamp || !jobType) {
  console.error("Usage: node scripts/backfill-summary.mjs <ISO timestamp> <afternoon|night>");
  process.exit(1);
}

if (jobType !== "afternoon" && jobType !== "night") {
  console.error("jobType must be 'afternoon' or 'night'");
  process.exit(1);
}

const config = loadConfig();
const cloudflareClient = new CloudflareClient(config);

await runServerSummaryJob(config, cloudflareClient, new Date(isoTimestamp), jobType);
console.log(`backfill-finished ${jobType} ${isoTimestamp}`);
