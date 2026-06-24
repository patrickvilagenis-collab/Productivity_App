// GET/POST /api/cron/closing-reminder
// Triggered every ~30 min by Vercel Cron. Fires only inside the user's local
// closing window, and only once per day (daily_briefings unique constraint).

import { NextResponse } from "next/server";
import Anthropic from "@anthropic-ai/sdk";
import { serverClient } from "@/lib/supabase";
import { sendMessage } from "@/lib/telegram";
import { closingSystemPrompt, closingUserPrompt } from "@/lib/prompts";
import { buildClosingSnapshot } from "@/lib/queries";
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
  const target = user?.closing_time ?? process.env.CLOSING_REMINDER_LOCAL_TIME ?? "21:30";

  // Allow ?force=1 to bypass the time gate for manual testing.
  const force = new URL(req.url).searchParams.get("force") === "1";
  if (!force && !withinWindow(tz, target)) {
    return NextResponse.json({ ok: true, skipped: "outside window" });
  }

  const localDate = localDateStr(tz);

  // Idempotency: bail if today's closing already exists.
  const { data: existing } = await db
    .from("daily_briefings")
    .select("id")
    .eq("briefing_date", localDate)
    .eq("type", "closing")
    .maybeSingle();
  if (existing) return NextResponse.json({ ok: true, skipped: "already sent" });

  const snapshot = await buildClosingSnapshot(localDate);

  const msg = await anthropic.messages.create({
    model: MODEL,
    max_tokens: 400,
    system: closingSystemPrompt(),
    messages: [{ role: "user", content: closingUserPrompt(snapshot) }],
  });
  const text = msg.content
    .filter((b): b is Anthropic.TextBlock => b.type === "text")
    .map((b) => b.text)
    .join("")
    .trim();

  await db.from("daily_briefings").insert({
    briefing_date: localDate,
    type: "closing",
    content: text,
    data: snapshot,
    sent_at: new Date().toISOString(),
  });
  await sendMessage(text);
  await db.from("agent_messages").insert({ direction: "outbound", channel: "telegram", content: text });

  return NextResponse.json({ ok: true, sent: true });
}
