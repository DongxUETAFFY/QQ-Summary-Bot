export class FishAudioClient {
    config;
    constructor(config) {
        this.config = config;
    }
    get isConfigured() {
        return Boolean(this.config.fishAudioApiKey && this.config.fishAudioReferenceId);
    }
    async synthesizeTaffyVoice(text) {
        if (!this.config.fishAudioApiKey || !this.config.fishAudioReferenceId) {
            throw new Error("Fish Audio is not configured");
        }
        const response = await fetch(`${this.config.fishAudioBaseUrl}/v1/tts`, {
            method: "POST",
            headers: {
                "content-type": "application/json",
                authorization: `Bearer ${this.config.fishAudioApiKey}`
            },
            body: JSON.stringify({
                text,
                reference_id: this.config.fishAudioReferenceId,
                format: "mp3",
                mp3_bitrate: 128,
                normalize: true,
                latency: "normal"
            })
        });
        if (!response.ok) {
            throw new Error(`Fish Audio TTS failed: ${response.status} ${await response.text()}`);
        }
        return response.arrayBuffer();
    }
}
