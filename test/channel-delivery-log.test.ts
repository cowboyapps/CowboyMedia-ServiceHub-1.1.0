import { test } from "node:test";
import assert from "node:assert/strict";
import { storage } from "../server/storage";
import { sendDiscordMessage } from "../server/discord";
import { sendTelegramMessage } from "../server/telegram";

test("real Discord and Telegram posts record sent, skipped and failed outcomes", async (t) => {
  const logs: { action: string; summary: string }[] = [];
  let enabled = false;
  let status = 200;
  t.mock.method(storage, "createActivityLog", async (log: any) => { logs.push(log); return log; });
  t.mock.method(storage, "getDiscordSettings", async () => ({ enabled, webhookUrl: "https://discord.com/api/webhooks/1/secret" }) as any);
  t.mock.method(storage, "getTelegramSettings", async () => ({ enabled, chatId: "1" }) as any);
  t.mock.method(console, "error", () => {});
  const previousToken = process.env.TELEGRAM_BOT_TOKEN;
  process.env.TELEGRAM_BOT_TOKEN = "123:test";
  t.after(() => {
    if (previousToken === undefined) delete process.env.TELEGRAM_BOT_TOKEN;
    else process.env.TELEGRAM_BOT_TOKEN = previousToken;
  });
  t.mock.method(globalThis, "fetch", async () => new Response(status === 200 ? "{}" : "nope", { status }));
  const send = async () => {
    await sendDiscordMessage({ embeds: [{ title: "Outage" }] } as any, "alert");
    await sendTelegramMessage("<b>Outage</b>", "service_update");
    await new Promise((resolve) => setImmediate(resolve));
  };

  await send();
  enabled = true;
  await send();
  status = 500;
  await send();

  assert.deepEqual(logs.map((l) => l.action), [
    "discord_skipped", "telegram_skipped",
    "discord_sent", "telegram_sent",
    "discord_failed", "telegram_failed",
  ]);
  assert.match(logs[0].summary, /Discord notifications disabled/);
  assert.ok(logs.every((l) => !l.summary.includes("secret")));
});
