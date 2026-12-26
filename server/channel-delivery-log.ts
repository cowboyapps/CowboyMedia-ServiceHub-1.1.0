import { storage } from "./storage";

export type ChannelResult = { ok: boolean; error?: string };

// Skip reasons come from our own settings checks, not from the remote service.
const SKIP_REASON = /disabled|not configured|No webhook URL|No chat ID/i;

function redact(text: string): string {
  return text
    .replace(/bot\d+:[\w-]+/g, "bot[redacted]")
    .replace(/(\/api\/webhooks\/)[^\s"']+/g, "$1[redacted]");
}

/** Record what happened to a real Discord/Telegram post in Admin Portal → Logs. */
export function recordChannelDelivery(
  channel: "Discord" | "Telegram",
  category: string,
  title: string,
  result: ChannelResult,
): void {
  const outcome = result.ok ? "sent" : SKIP_REASON.test(result.error ?? "") ? "skipped" : "failed";
  const kind = category.replace(/_/g, " ");
  const reason = result.ok ? undefined : redact(result.error ?? "Unknown error").slice(0, 500);
  // Logging must never block or break the post itself.
  Promise.resolve()
    .then(() => storage.createActivityLog({
      category: "channel_post",
      action: `${channel.toLowerCase()}_${outcome}`,
      summary: `${channel} ${outcome}: ${kind} "${title.slice(0, 120)}"${reason ? ` — ${reason.slice(0, 160)}` : ""}`,
      details: JSON.stringify({ channel, type: kind, title, outcome, ...(reason ? { reason } : {}) }),
    }))
    .catch((e) => console.error(`[${channel}] Could not record delivery:`, e instanceof Error ? e.message : e));
}
