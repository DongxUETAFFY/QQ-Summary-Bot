import { createServer } from "node:http";
import { loadConfig } from "./config.js";
import { CloudflareClient } from "./cloudflare-client.js";
import { runDeliveryCycle } from "./delivery-worker.js";
import { handleNapcatGroupEvent } from "./napcat-event-handler.js";
import { NapCatClient } from "./napcat-client.js";
import { runScheduledSummaryTick } from "./summary-runner.js";
const config = loadConfig();
const cloudflareClient = new CloudflareClient(config);
const napcatClient = new NapCatClient(config);
async function readJsonBody(request) {
    const chunks = [];
    for await (const chunk of request) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    const body = Buffer.concat(chunks).toString("utf8").replace(/^\uFEFF/, "");
    return JSON.parse(body);
}
createServer(async (request, response) => {
    try {
        if (request.method === "POST" && request.url === "/napcat/events") {
            const event = await readJsonBody(request);
            const result = await handleNapcatGroupEvent(event, config, {
                cloudflareClient,
                napcatClient
            });
            response.writeHead(200, { "content-type": "application/json" });
            response.end(JSON.stringify(result));
            return;
        }
        if (request.method === "GET" && request.url === "/healthz") {
            response.writeHead(200, { "content-type": "application/json" });
            response.end(JSON.stringify({ ok: true }));
            return;
        }
        response.writeHead(404, { "content-type": "application/json" });
        response.end(JSON.stringify({ error: "not_found" }));
    }
    catch (error) {
        console.error("napcat events request failed", error);
        response.writeHead(500, { "content-type": "application/json" });
        response.end(JSON.stringify({ error: error instanceof Error ? error.message : String(error) }));
    }
}).listen(config.port, () => {
    console.log(`sync-agent listening on ${config.port}`);
});
setInterval(() => {
    runDeliveryCycle(config, cloudflareClient, napcatClient).catch((error) => {
        console.error("delivery cycle failed", error);
    });
}, config.pollIntervalMs);
runDeliveryCycle(config, cloudflareClient, napcatClient).catch((error) => {
    console.error("initial delivery cycle failed", error);
});
setInterval(() => {
    runScheduledSummaryTick(config, cloudflareClient).catch((error) => {
        console.error("summary schedule tick failed", error);
    });
}, config.summaryCheckIntervalMs);
runScheduledSummaryTick(config, cloudflareClient).catch((error) => {
    console.error("initial summary schedule tick failed", error);
});
