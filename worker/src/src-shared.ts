import { findOrCreateSummaryJob } from "./lib/db";
import { getWindowForJob } from "./lib/time-window";
import type { Env, JobType } from "./types";

export async function runSummaryJob(env: Env, date: Date, jobType: JobType): Promise<void> {
  const window = getWindowForJob(date, jobType);
  await findOrCreateSummaryJob(env.DB, jobType, window.windowStart, window.windowEnd);
}
