import { json, requireAgentAuth } from "./lib/auth";
import { inferScheduledJobType } from "./lib/time-window";
import { handleDeliveryPdf, handleDeliveryResult, handleGetPendingDeliveries } from "./routes/deliveries";
import { handleGroupChat } from "./routes/chat";
import { handleIngest } from "./routes/ingest";
import { handleManualRun } from "./routes/manual";
import { handleCompleteSummaryJob, handleFailSummaryJob, handleGetPendingSummaryJobs, handlePrepareSummaryJob } from "./routes/summary-jobs";
import { runSummaryJob } from "./src-shared";
import type { Env } from "./types";

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname.startsWith("/api/")) {
      const authError = requireAgentAuth(request, env);
      if (authError) {
        return authError;
      }
    }

    if (request.method === "POST" && url.pathname === "/api/ingest/message") {
      return handleIngest(request, env);
    }

    if (request.method === "GET" && url.pathname === "/api/agent/pending-deliveries") {
      return handleGetPendingDeliveries(request, env);
    }

    if (request.method === "POST" && url.pathname === "/api/agent/delivery-result") {
      return handleDeliveryResult(request, env);
    }

    if (request.method === "GET" && url.pathname.startsWith("/api/agent/deliveries/") && url.pathname.endsWith("/pdf")) {
      const parts = url.pathname.split("/");
      const deliveryTaskId = Number(parts[4]);
      if (!Number.isFinite(deliveryTaskId)) {
        return json({ error: "invalid_delivery_task_id" }, 400);
      }
      return handleDeliveryPdf(deliveryTaskId, env);
    }

    if (request.method === "POST" && url.pathname === "/api/internal/run-summary") {
      return handleManualRun(request, env, ctx);
    }

    if (request.method === "POST" && url.pathname === "/api/internal/summary-jobs/prepare") {
      return handlePrepareSummaryJob(request, env);
    }

    if (request.method === "GET" && url.pathname === "/api/internal/summary-jobs/pending") {
      return handleGetPendingSummaryJobs(env);
    }

    if (request.method === "POST" && url.pathname === "/api/internal/summary-jobs/complete") {
      return handleCompleteSummaryJob(request, env);
    }

    if (request.method === "POST" && url.pathname === "/api/internal/summary-jobs/fail") {
      return handleFailSummaryJob(request, env);
    }

    if (request.method === "POST" && url.pathname === "/api/internal/chat-command") {
      return handleGroupChat(request, env, ctx);
    }

    if (request.method === "GET" && url.pathname === "/api/internal/debug-env") {
      return json({
        hasAgentToken: Boolean(env.AGENT_TOKEN),
        hasVolcengineApiKey: Boolean(env.VOLCENGINE_API_KEY),
        hasVolcengineModel: Boolean(env.VOLCENGINE_MODEL),
        hasVolcengineChatModel: Boolean(env.VOLCENGINE_CHAT_MODEL),
        hasRecipientQQ: Boolean(env.REPORT_RECIPIENT_QQ),
        hasMonitoredGroupId: Boolean(env.MONITORED_GROUP_ID),
        hasBrowser: Boolean(env.BROWSER),
        volcengineModel: env.VOLCENGINE_MODEL,
        volcengineChatModel: env.VOLCENGINE_CHAT_MODEL,
        volcengineBaseUrl: env.VOLCENGINE_BASE_URL,
        monitoredGroupId: env.MONITORED_GROUP_ID
      });
    }

    return json({ ok: true, service: "qq-learning-bot" });
  },

  async scheduled(controller: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
    const scheduledAt = new Date(controller.scheduledTime);
    const jobType = inferScheduledJobType(scheduledAt);
    ctx.waitUntil(runSummaryJob(env, scheduledAt, jobType));
  }
};
