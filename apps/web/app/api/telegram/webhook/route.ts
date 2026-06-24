// POST /api/telegram/webhook
// Receives Telegram updates. Single-user: verify the secret header and that the
// sender is the owner, then ingest the capture and return 200 fast. Processing
// (transcribe + categorize) is kicked off without blocking the webhook ack.
//
// STUB: shows the control flow; wire up storage + DB during Phase 1.

import { NextResponse } from "next/server";
import { serverClient, AUDIO_BUCKET } from "@/lib/supabase";
import { isOwner, verifyWebhook, downloadFile, sendMessage } from "@/lib/telegram";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(req: Request) {
  if (!verifyWebhook(req)) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }

  const update = await req.json();
  const msg = update.message;
  const chatId = msg?.chat?.id;

  // Reject anyone who isn't the single owner.
  if (!chatId || !isOwner(chatId)) {
    return NextResponse.json({ ok: true }); // 200 so Telegram stops retrying
  }

  const db = serverClient();

  // ── Voice note ──────────────────────────────────────────────────────────
  if (msg.voice) {
    const { bytes, path } = await downloadFile(msg.voice.file_id);
    const storagePath = `voice-notes/${msg.message_id}.oga`;
    await db.storage.from(AUDIO_BUCKET).upload(storagePath, bytes, {
      contentType: "audio/ogg",
      upsert: true,
    });
    const { data: capture } = await db
      .from("raw_captures")
      .insert({ source: "telegram", input_type: "voice", audio_path: storagePath, status: "pending" })
      .select("id")
      .single();

    // Fire-and-forget processing; reply when it finishes (see captures/process).
    void kickProcess(capture?.id);
    return NextResponse.json({ ok: true });
  }

  // ── Text message ────────────────────────────────────────────────────────
  if (msg.text) {
    const { data: capture } = await db
      .from("raw_captures")
      .insert({ source: "telegram", input_type: "text", raw_text: msg.text, transcript: msg.text, status: "pending" })
      .select("id")
      .single();
    void kickProcess(capture?.id);
    return NextResponse.json({ ok: true });
  }

  await sendMessage("I can log voice notes or text. Send me one of those!");
  return NextResponse.json({ ok: true });
}

// Trigger the processing route without awaiting it (keeps the webhook fast).
async function kickProcess(captureId?: string) {
  if (!captureId) return;
  await fetch(`${process.env.NEXT_PUBLIC_APP_URL}/api/captures/process`, {
    method: "POST",
    headers: { authorization: `Bearer ${process.env.CRON_SECRET}` },
    body: JSON.stringify({ captureId }),
  }).catch(() => {});
}
