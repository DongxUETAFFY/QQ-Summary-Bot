import { json } from "../lib/auth";
import { completeDeliveryTask, failDeliveryTask, getDeliveryPdfHtml, getPendingDeliveries, markDeliveryAttempt } from "../lib/db";
import { renderPdf } from "../lib/pdf";
import type { Env } from "../types";

export async function handleGetPendingDeliveries(_request: Request, env: Env): Promise<Response> {
  const tasks = await getPendingDeliveries(env.DB);

  return json({
    tasks: tasks.map((task) => ({
      id: task.id,
      summary_job_id: task.summary_job_id,
      recipient_qq: task.recipient_qq,
      text_payload: task.text_payload,
      pdf_url: `/api/agent/deliveries/${task.id}/pdf`
    }))
  });
}

export async function handleDeliveryResult(request: Request, env: Env): Promise<Response> {
  const payload = (await request.json()) as {
    task_id?: number;
    success?: boolean;
    text_sent?: boolean;
    error_message?: string;
  };

  if (!payload.task_id || typeof payload.success !== "boolean") {
    return json({ error: "missing_fields" }, 400);
  }

  await markDeliveryAttempt(env.DB, payload.task_id);

  if (payload.success) {
    await completeDeliveryTask(env.DB, payload.task_id);
    return json({ ok: true });
  }

  await failDeliveryTask(
    env.DB,
    payload.task_id,
    payload.error_message || "delivery_failed",
    payload.text_sent ? "partial_failed" : "failed"
  );

  return json({ ok: true });
}

export async function handleDeliveryPdf(deliveryTaskId: number, env: Env): Promise<Response> {
  const row = await getDeliveryPdfHtml(env.DB, deliveryTaskId);
  if (!row) {
    return new Response("Not found", { status: 404 });
  }

  const pdf = await renderPdf(env, row.reportHtml);
  return new Response(pdf, {
    headers: {
      "content-type": "application/pdf",
      "content-disposition": `attachment; filename="qq-summary-${row.summaryJobId}.pdf"`
    }
  });
}
