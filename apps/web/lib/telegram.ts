// Telegram Bot API helpers. Single-user: only TELEGRAM_OWNER_CHAT_ID may talk.
//
// STUB: minimal fetch wrappers; flesh out during Phase 1.

const TOKEN = process.env.TELEGRAM_BOT_TOKEN!;
const API = `https://api.telegram.org/bot${TOKEN}`;
const FILE_API = `https://api.telegram.org/file/bot${TOKEN}`;

export const OWNER_CHAT_ID = process.env.TELEGRAM_OWNER_CHAT_ID!;

/** True only if the incoming chat id is the single allowed owner. */
export function isOwner(chatId: string | number): boolean {
  return String(chatId) === OWNER_CHAT_ID;
}

/** Verify the secret header Telegram echoes back on each webhook call. */
export function verifyWebhook(req: Request): boolean {
  const got = req.headers.get("x-telegram-bot-api-secret-token");
  return !!got && got === process.env.TELEGRAM_WEBHOOK_SECRET;
}

export async function sendMessage(text: string, chatId: string = OWNER_CHAT_ID): Promise<void> {
  await fetch(`${API}/sendMessage`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ chat_id: chatId, text }),
  });
}

/** Resolve a Telegram file_id to downloadable bytes. */
export async function downloadFile(fileId: string): Promise<{ bytes: Blob; path: string }> {
  const meta = await fetch(`${API}/getFile?file_id=${fileId}`).then((r) => r.json());
  const path: string = meta.result.file_path;
  const bytes = await fetch(`${FILE_API}/${path}`).then((r) => r.blob());
  return { bytes, path };
}
