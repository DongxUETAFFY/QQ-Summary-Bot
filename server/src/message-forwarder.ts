import type { GroupChatCommandPayload, NapCatGroupEvent, ServerConfig } from "./types.js";

const CHAT_COMMAND_PREFIX = "/testseed";
const TAFFY_TEXT_COMMAND_PREFIX = "/testseedtaffy";
const REMOVED_TAFFY_VOICE_COMMAND_PREFIX = "/testseedtaffyyy";
const DEFAULT_MENTION_PROMPT = "请简单介绍你能帮忙做什么，并提示大家可以直接在 @ 后面提问。";

function normalizeGroupText(event: NapCatGroupEvent): string {
  return typeof event.raw_message === "string" ? event.raw_message.trim() : "";
}

function extractMentionPrompt(event: NapCatGroupEvent, botQQ: string): string | null {
  const text = normalizeGroupText(event);
  const cqAtPattern = new RegExp(`\\[CQ:at,qq=${botQQ}(?:,[^\\]]*)?\\]`, "g");

  if (cqAtPattern.test(text)) {
    const prompt = text.replace(cqAtPattern, "").trim();
    return prompt || DEFAULT_MENTION_PROMPT;
  }

  if (!Array.isArray(event.message)) {
    return null;
  }

  const hasBotMention = event.message.some((segment) => {
    if (!segment || typeof segment !== "object") {
      return false;
    }
    const typed = segment as { type?: string; data?: { qq?: string | number } };
    return typed.type === "at" && String(typed.data?.qq) === botQQ;
  });

  if (!hasBotMention) {
    return null;
  }

  const prompt = event.message
    .flatMap((segment) => {
      if (!segment || typeof segment !== "object") {
        return [];
      }
      const typed = segment as { type?: string; data?: { text?: string } };
      return typed.type === "text" && typed.data?.text ? [typed.data.text] : [];
    })
    .join(" ")
    .trim();

  return prompt || DEFAULT_MENTION_PROMPT;
}

export function buildIngestPayload(event: NapCatGroupEvent, config: ServerConfig) {
  if (event.post_type !== "message" || event.message_type !== "group") {
    return null;
  }

  if (String(event.group_id) !== config.monitoredGroupId) {
    return null;
  }

  const text = normalizeGroupText(event);
  if (!text) {
    return null;
  }

  return {
    group_id: String(event.group_id),
    group_name: "Configured QQ Group",
    message_id: String(event.message_id ?? `${event.group_id}-${event.time ?? Date.now()}`),
    user_id: String(event.user_id ?? "unknown"),
    user_name: event.sender?.card || event.sender?.nickname || "Unknown",
    text,
    raw_event: event,
    sent_at: event.time
      ? new Date(event.time * 1000).toISOString().replace("Z", "+00:00")
      : new Date().toISOString().replace("Z", "+00:00")
  };
}

export function buildChatCommandPayload(
  event: NapCatGroupEvent,
  config: ServerConfig
): GroupChatCommandPayload | null {
  if (event.post_type !== "message" || event.message_type !== "group") {
    return null;
  }

  if (String(event.group_id) !== config.monitoredGroupId) {
    return null;
  }

  const text = normalizeGroupText(event);
  if (text.startsWith(REMOVED_TAFFY_VOICE_COMMAND_PREFIX)) {
    return null;
  }

  const matchedPrefix = text.startsWith(TAFFY_TEXT_COMMAND_PREFIX)
    ? TAFFY_TEXT_COMMAND_PREFIX
    : text.startsWith(CHAT_COMMAND_PREFIX)
      ? CHAT_COMMAND_PREFIX
      : null;

  if (!matchedPrefix) {
    const mentionPrompt = extractMentionPrompt(event, config.botQQ);
    if (!mentionPrompt) {
      return null;
    }

    return {
      group_id: String(event.group_id),
      message_id: String(event.message_id ?? `${event.group_id}-${event.time ?? Date.now()}`),
      user_id: String(event.user_id ?? "unknown"),
      user_name: event.sender?.card || event.sender?.nickname || "Unknown",
      prompt: mentionPrompt,
      mode: "text"
    };
  }

  const prompt = text.slice(matchedPrefix.length).trim();
  if (!prompt) {
    return null;
  }

  return {
    group_id: String(event.group_id),
    message_id: String(event.message_id ?? `${event.group_id}-${event.time ?? Date.now()}`),
    user_id: String(event.user_id ?? "unknown"),
    user_name: event.sender?.card || event.sender?.nickname || "Unknown",
    prompt,
    mode: matchedPrefix === TAFFY_TEXT_COMMAND_PREFIX ? "taffy_text" : "text"
  };
}
