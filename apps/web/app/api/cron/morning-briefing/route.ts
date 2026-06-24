// GET/POST /api/cron/morning-briefing
// Triggered every ~30 min by Vercel Cron. Fires only inside the user's local
// morning window, once per day. Built from yesterday's data + open state.

import { NextResponse } from "next/server";
import Anthropic from "@anthropic-ai/sdk";
import { serverClient } from "@/lib/supabase";
import { sendMessage } from "@/lib/telegram";
import { morningSystemPrompt, morningUserPrompt } from "@/lib/prompts";
import { buildMorningSnapshot } from "@/lib/queries";
import { localDateStr, withinWindow } from "@/lib/time";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
const MODEL = process.env.CLAUDE_BRIEFING_MODEL ?? "claude-opus-4-8";

export async function POST(req: Request) {
  return handle(req);
}
export async function GET(req: Request) {
  return handle(req);
}

async function handle(req: Request) {
  if (req.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }
  const db = serverClient();
  const { data: user } = await db.from("app_user").select("*").single();
  const tz = user?.timezone ?? process.env.USER_TIMEZONE ?? "UTC";
  const target = user?.morning_time ?? process.env.MORNING_BRIEFING_LOCAL_TIME ?? "07:30";

  const force = new URL(req.url).searchParams.get("force") === "1";
  if (!force && !withinWindow(tz, target)) {
    return NextResponse.json({ ok: true, skipped: "outside window" });
  }

  const localDate = localDateStr(tz);

  const { data: existing } = await db
    .from("daily_briefings")
    .select("id")
    .eq("briefing_date", localDate)
    .eq("type", "morning")
    .maybeSingle();
  if (existing) return NextResponse.json({ ok: true, skipped: "already sent" });

  const snapshot = await buildMorningSnapshot(localDate);

  const msg = await anthropic.messages.create({
    model: MODEL,
    max_tokens: 500,
    system: morningSystemPrompt(),
    messages: [{ role: "user", content: morningUserPrompt(snapshot) }],
  });
  const text = msg.content
    .filter((b): b is Anthropic.TextBlock => b.type === "text")
    .map((b) => b.text)
    .join("")
    .trim();

  await db.from("daily_briefings").insert({
    briefing_date: localDate,
    type: "morning",
    content: text,
    data: snapshot,
    sent_at: new Date().toISOString(),
  });
  await sendMessage(text);
  await db.from("agent_messages").insert({ direction: "outbound", channel: "telegram", content: text });

  return NextResponse.json({ ok: true, sent: true });
}
