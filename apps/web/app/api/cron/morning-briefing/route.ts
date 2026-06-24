// GET/POST /api/cron/morning-briefing
// Triggered every ~30 min by Vercel Cron. Fires only inside the user's local
// morning window, once per day. Built from yesterday's data + open state.
//
// STUB: shows the timezone gate + idempotency + Claude call; wire up in Phase 3.

import { NextResponse } from "next/server";
import Anthropic from "@anthropic-ai/sdk";
import { serverClient } from "@/lib/supabase";
import { sendMessage } from "@/lib/telegram";
import { morningSystemPrompt, morningUserPrompt } from "@/lib/prompts";
import type { MorningSnapshot } from "@/lib/types";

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

  const { localDate, withinWindow } = nowInTz(user?.timezone ?? "UTC", user?.morning_time ?? "07:30");
  if (!withinWindow) return NextResponse.json({ ok: true, skipped: "outside window" });

  const { data: existing } = await db
    .from("daily_briefings")
    .select("id")
    .eq("briefing_date", localDate)
    .eq("type", "morning")
    .maybeSingle();
  if (existing) return NextResponse.json({ ok: true, skipped: "already sent" });

  const snapshot = await buildMorningSnapshot(db, localDate);

  const msg = await anthropic.messages.create({
    model: MODEL,
    max_tokens: 500,
    system: morningSystemPrompt(),
    messages: [{ role: "user", content: morningUserPrompt(snapshot) }],
  });
  const text = msg.content.filter((b): b is Anthropic.TextBlock => b.type === "text").map((b) => b.text).join("").trim();

  await db.from("daily_briefings").insert({ briefing_date: localDate, type: "morning", content: text, data: snapshot, sent_at: new Date().toISOString() });
  await sendMessage(text);
  await db.from("agent_messages").insert({ direction: "outbound", channel: "telegram", content: text });
  return NextResponse.json({ ok: true });
}

// ── helpers (STUB) ──────────────────────────────────────────────────────────
function nowInTz(_tz: string, _target: string): { localDate: string; withinWindow: boolean } {
  return { localDate: new Date().toISOString().slice(0, 10), withinWindow: true };
}

async function buildMorningSnapshot(_db: ReturnType<typeof serverClient>, today: string): Promise<MorningSnapshot> {
  // Real impl: top tasks for today, deadlines next 7d, open points, yesterday's
  // learning/success/failure, habit streaks. Stubbed empty.
  return { today, top_tasks: [], deadlines_next_7d: [], open_points: [], habits: [] };
}
