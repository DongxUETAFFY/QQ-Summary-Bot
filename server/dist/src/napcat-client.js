import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
export class NapCatClient {
    config;
    constructor(config) {
        this.config = config;
    }
    get headers() {
        const headers = {
            "content-type": "application/json"
        };
        if (this.config.napCatAccessToken) {
            headers.Authorization = `Bearer ${this.config.napCatAccessToken}`;
        }
        return headers;
    }
    async sendPrivateText(userId, message) {
        const response = await fetch(`${this.config.napCatBaseUrl}/send_private_msg`, {
            method: "POST",
            headers: this.headers,
            body: JSON.stringify({
                user_id: Number(userId),
                message
            })
        });
        if (!response.ok) {
            throw new Error(`Failed to send private text: ${response.status} ${await response.text()}`);
        }
    }
    async sendPrivateFile(userId, fileName, pdfBuffer) {
        await mkdir(this.config.downloadDir, { recursive: true });
        const filePath = path.join(this.config.downloadDir, fileName);
        await writeFile(filePath, Buffer.from(pdfBuffer));
        const response = await fetch(`${this.config.napCatBaseUrl}/send_private_msg`, {
            method: "POST",
            headers: this.headers,
            body: JSON.stringify({
                user_id: Number(userId),
                message: [
                    {
                        type: "file",
                        data: {
                            file: `file://${filePath}`
                        }
                    }
                ]
            })
        });
        if (!response.ok) {
            throw new Error(`Failed to send private file: ${response.status} ${await response.text()}`);
        }
    }
    async sendGroupText(groupId, message) {
        const response = await fetch(`${this.config.napCatBaseUrl}/send_group_msg`, {
            method: "POST",
            headers: this.headers,
            body: JSON.stringify({
                group_id: Number(groupId),
                message
            })
        });
        if (!response.ok) {
            throw new Error(`Failed to send group text: ${response.status} ${await response.text()}`);
        }
    }
}
