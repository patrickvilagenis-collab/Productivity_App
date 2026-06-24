// Register the Telegram webhook so updates are delivered to your deployment.
// Run once after deploying:  npm run setup:webhook
//
// Requires in env: TELEGRAM_BOT_TOKEN, TELEGRAM_WEBHOOK_SECRET, NEXT_PUBLIC_APP_URL

export {}; // make this a module (enables top-level await)

const token = process.env.TELEGRAM_BOT_TOKEN;
const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
const appUrl = process.env.NEXT_PUBLIC_APP_URL;

if (!token || !secret || !appUrl) {
  console.error("Missing TELEGRAM_BOT_TOKEN, TELEGRAM_WEBHOOK_SECRET, or NEXT_PUBLIC_APP_URL");
  process.exit(1);
}

const url = `${appUrl.replace(/\/$/, "")}/api/telegram/webhook`;

const res = await fetch(`https://api.telegram.org/bot${token}/setWebhook`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({
    url,
    secret_token: secret,
    allowed_updates: ["message"],
    drop_pending_updates: true,
  }),
});

const json = await res.json();
console.log(json.ok ? `✅ Webhook set → ${url}` : `❌ Failed: ${JSON.stringify(json)}`);
process.exit(json.ok ? 0 : 1);
