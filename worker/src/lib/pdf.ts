import puppeteer from "@cloudflare/puppeteer";
import type { Env } from "../types";

export async function renderPdf(env: Env, html: string): Promise<ArrayBuffer> {
  if (!env.BROWSER) {
    throw new Error("Missing BROWSER binding");
  }

  const browser = await puppeteer.launch(env.BROWSER);
  try {
    const page = await browser.newPage();
    await page.setContent(html, { waitUntil: "networkidle0" });
    const buffer = await page.pdf({
      format: "A4",
      printBackground: true,
      margin: {
        top: "16mm",
        right: "12mm",
        bottom: "16mm",
        left: "12mm"
      }
    });
    const normalized = new Uint8Array(buffer.byteLength);
    normalized.set(buffer);
    return normalized.buffer as ArrayBuffer;
  } finally {
    await browser.close();
  }
}
