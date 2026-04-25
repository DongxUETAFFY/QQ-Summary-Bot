import { mkdir } from "node:fs/promises";
export async function runDeliveryCycle(config, cloudflareClient, napcatClient) {
    await mkdir(config.downloadDir, { recursive: true });
    const tasks = await cloudflareClient.getPendingDeliveries();
    for (const task of tasks) {
        let textSent = false;
        try {
            await napcatClient.sendPrivateText(task.recipient_qq, task.text_payload);
            textSent = true;
            const pdf = await cloudflareClient.downloadPdf(task);
            await napcatClient.sendPrivateFile(task.recipient_qq, `qq-summary-${task.summary_job_id}.pdf`, pdf);
            await cloudflareClient.reportDeliveryResult(task.id, true, true);
        }
        catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            await cloudflareClient.reportDeliveryResult(task.id, false, textSent, message);
        }
    }
}
