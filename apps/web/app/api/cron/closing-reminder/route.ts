// GET/POST /api/cron/closing-reminder
// Triggered every ~30 min by Vercel Cron. Fires only inside the user's local
// closing window, and only once per day (daily_briefings unique constraint).
//
// STUB: shows the timezone gate + idempotency + Claude call; wire up in Phase 3.

import { NextResponse } from "next/server";
import Anthropic from "@anthropic-ai/sdk";
import { serverClient } from "@/lib/supabase";
import { sendMessage } from "@/lib/telegram";
import { closingSystemPrompt, closingUserPrompt } from "@/lib/prompts";
import type { ClosingSnapshot } from "@/lib/types";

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

  // Timezone gate: only proceed if "now" in user's tz is within the closing window.
  const { localDate, withinWindow } = nowInTz(user?.timezone ?? "UTC", user?.closing_time ?? "21:30");
  if (!withinWindow) return NextResponse.json({ ok: true, skipped: "outside window" });

  // Idempotency: bail if today's closing already exists.
  const { data: existing } = await db
    .from("daily_briefings")
    .select("id")
    .eq("briefing_date", localDate)
    .eq("type", "closing")
    .maybeSingle();
  if (existing) return NextResponse.json({ ok: true, skipped: "already sent" });

  const snapshot = await buildClosingSnapshot(db, localDate); // query items (impl in Phase 3)

  const msg = await anthropic.messages.create({
    model: MODEL,
    max_tokens: 400,
    system: closingSystemPrompt(),
    messages: [{ role: "user", content: closingUserPrompt(snapshot) }],
  });
  const text = msg.content.filter((b): b is Anthropic.TextBlock => b.type === "text").map((b) => b.text).join("").trim();

  await db.from("daily_briefings").insert({ briefing_date: localDate, type: "closing", content: text, data: snapshot, sent_at: new Date().toISOString() });
  await sendMessage(text);
  await db.from("agent_messages").insert({ direction: "outbound", channel: "telegram", content: text });
  return NextResponse.json({ ok: true });
}

// ── helpers (STUB) ──────────────────────────────────────────────────────────
function nowInTz(_tz: string, _target: string): { localDate: string; withinWindow: boolean } {
  // Real impl: use Intl.DateTimeFormat with timeZone to get local HH:mm + date,
  // return withinWindow=true if within ~30 min of target. Stubbed permissive.
  return { localDate: new Date().toISOString().slice(0, 10), withinWindow: true };
}

async function buildClosingSnapshot(_db: ReturnType<typeof serverClient>, date: string): Promise<ClosingSnapshot> {
  // Real impl: query items for `date` grouped by category, open carryover,
  // deadlines tomorrow, habit logs. Stubbed empty.
  return { date, completed: [], still_open: [], deadlines_tomorrow: [], habits_done: [], habits_missed: [] };
}
