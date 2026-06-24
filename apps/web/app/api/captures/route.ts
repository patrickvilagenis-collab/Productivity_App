// POST /api/captures   { text }
// Web "quick add": store a text capture and categorize it synchronously, so the
// dashboard can refresh and show the new items immediately. Same categorizer as
// the voice pipeline — just skips transcription.

import { NextResponse } from "next/server";
import { serverClient } from "@/lib/supabase";
import { categorize } from "@/lib/categorize";
import { localDateStr } from "@/lib/time";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(req: Request) {
  const { text } = await req.json().catch(() => ({ text: "" }));
  if (!text?.trim()) {
    return NextResponse.json({ ok: false, error: "empty" }, { status: 400 });
  }

  const db = serverClient();
  const { data: user } = await db.from("app_user").select("timezone").single();
  const tz = user?.timezone ?? process.env.USER_TIMEZONE ?? "UTC";
  const today = localDateStr(tz);

  const { data: capture } = await db
    .from("raw_captures")
    .insert({ source: "web", input_type: "text", raw_text: text, transcript: text, status: "processing" })
    .select("id")
    .single();

  const { data: habits } = await db.from("habits").select("name").eq("active", true);
  const items = await categorize(text, {
    today,
    timezone: tz,
    habitNames: (habits ?? []).map((h) => h.name),
  });

  await db.from("items").insert(items.map((it) => ({ ...it, capture_id: capture?.id, source_date: today })));
  await db.from("raw_captures").update({ status: "processed", processed_at: new Date().toISOString() }).eq("id", capture?.id);

  return NextResponse.json({ ok: true, count: items.length });
}
