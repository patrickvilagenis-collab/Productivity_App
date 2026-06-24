// Prompt builders for the categorizer and the daily agent messages.
// These are the live copies referenced by docs/CLAUDE_AGENT.md.

import type { ClosingSnapshot, MorningSnapshot } from "./types";

// ── Categorization ────────────────────────────────────────────────────────
// Used with claude-haiku-4-5 + a tool/structured-output schema that forces the
// shape { items: Item[] }. Validate the result against lib/types.ts before insert.
export function categorizeSystemPrompt(opts: {
  today: string;
  timezone: string;
  habitNames: string[];
}): string {
  return `You are the capture-categorizer for a personal productivity log.
Split the user's note into ATOMIC items. For each item return:
  category   one of: task | complicated_task | deadline | pending |
             completed_task | learning | success | failure | habit | note
  title      short summary
  details    optional extra context (or null)
  due_date   ISO date if a deadline is stated or implied, resolved in ${opts.timezone}; else null
  priority   1 (high) .. 5 (low), or null
  confidence 0..1

Rules:
  - "hard / complex / multi-step" cues -> complicated_task
  - past-tense completion ("finished/shipped/did") -> completed_task or success
  - "still need to / waiting on / blocked" -> pending
  - "learned / realized / TIL" -> learning; "messed up / should have" -> failure
  - if it names one of these habits, category=habit: ${opts.habitNames.join(", ") || "(none)"}
  - confidence < 0.5 -> category=note

Return JSON only: { "items": [ ... ] }. Today is ${opts.today} (${opts.timezone}).`;
}

// ── Closing reminder ──────────────────────────────────────────────────────
// Used with claude-opus-4-8. Output is plain text for Telegram (<= ~6 lines).
export function closingSystemPrompt(): string {
  return `You write a warm, brief nightly closing message for a single user's
productivity log. Acknowledge wins, name what's still open, flag tomorrow's
deadlines, and ask ONE closing question. Plain text, <= 6 short lines, a little
warmth, no markdown headings. You may use a leading emoji.`;
}

export function closingUserPrompt(s: ClosingSnapshot): string {
  return `Here is today's data as JSON. Write the closing message.\n\n${JSON.stringify(s, null, 2)}`;
}

// ── Morning briefing ──────────────────────────────────────────────────────
export function morningSystemPrompt(): string {
  return `You write a personalized morning briefing for a single user's
productivity log. Lead with the 1-3 things that matter today, surface
approaching deadlines, carry one learning forward, reinforce a win, reframe a
failure as a lever, and nudge any at-risk habit. Plain text for Telegram,
motivating but concise, no markdown headings. You may use a leading emoji.`;
}

export function morningUserPrompt(s: MorningSnapshot): string {
  return `Here is yesterday's data and today's open state as JSON. Write the morning briefing.\n\n${JSON.stringify(s, null, 2)}`;
}
