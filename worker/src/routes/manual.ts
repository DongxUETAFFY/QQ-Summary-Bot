import { json } from "../lib/auth";
import { runSummaryJob } from "../src-shared";
import type { Env, JobType } from "../types";

export async function handleManualRun(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
  const payload = (await request.json()) as { job_type?: JobType; at?: string };
  if (!payload.job_type) {
    return json({ error: "missing_job_type" }, 400);
  }

  ctx.waitUntil(runSummaryJob(env, new Date(payload.at || Date.now()), payload.job_type));
  return json({ ok: true, queued: true }, 202);
}
