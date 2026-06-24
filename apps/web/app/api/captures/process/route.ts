// POST /api/captures/process   { captureId }
// Transcribe (if voice) + categorize a pending capture, persist items, ack in
// Telegram. Internal route — requires CRON_SECRET. Idempotent on capture status.
//
// STUB: shows the pipeline; wire up during Phase 1.

import { NextResponse } from "next/server";
import { serverClient, AUDIO_BUCKET } from "@/lib/supabase";
import { transcribe } from "@/lib/transcribe";
import { categorize } from "@/lib/categorize";
import { sendMessage } from "@/lib/telegram";
import { localDateStr } from "@/lib/time";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(req: Request) {
  if (req.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }
  const { captureId } = await req.json();
  const db = serverClient();

  const { data: cap } = await db.from("raw_captures").select("*").eq("id", captureId).single();
  if (!cap || cap.status === "processed") return NextResponse.json({ ok: true });
  await db.from("raw_captures").update({ status: "processing" }).eq("id", captureId);

  try {
    // 1. transcript
    let transcript = cap.transcript as string | null;
    if (!transcript && cap.audio_path) {
      const { data: blob } = await db.storage.from(AUDIO_BUCKET).download(cap.audio_path);
      transcript = await transcribe(blob as Blob);
      await db.from("raw_captures").update({ transcript }).eq("id", captureId);
    }

    // 2. categorize
    const { data: user } = await db.from("app_user").select("timezone").single();
    const { data: habits } = await db.from("habits").select("name").eq("active", true);
    const tz = user?.timezone ?? process.env.USER_TIMEZONE ?? "UTC";
    const today = localDateStr(tz);
    const items = await categorize(transcript ?? "", {
      today,
      timezone: tz,
      habitNames: (habits ?? []).map((h) => h.name),
    });

    // 3. persist
    await db.from("items").insert(items.map((it) => ({ ...it, capture_id: captureId, source_date: today })));
    await db.from("raw_captures").update({ status: "processed", processed_at: new Date().toISOString() }).eq("id", captureId);

    // 4. ack
    await sendMessage(`✅ Logged ${items.length} item(s): ${summarize(items)}`);
    return NextResponse.json({ ok: true, count: items.length });
  } catch (e) {
    await db.from("raw_captures").update({ status: "failed", error: String(e) }).eq("id", captureId);
    return NextResponse.json({ ok: false, error: String(e) }, { status: 500 });
  }
}

function summarize(items: { category: string }[]): string {
  const counts: Record<string, number> = {};
  for (const it of items) counts[it.category] = (counts[it.category] ?? 0) + 1;
  return Object.entries(counts).map(([c, n]) => `${n} ${c}`).join(", ");
}
