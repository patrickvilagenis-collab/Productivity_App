# Implementation roadmap

Ordered so the **voice → transcribe → categorize → Telegram-ack** loop — the
actual product — works end to end before anything else is polished. Each phase
is shippable on its own.

---

## Phase 0 — Foundations (½ day)

- [ ] Create Supabase project; run `supabase/schema.sql`.
- [ ] Create private Storage bucket `voice-notes`.
- [ ] Insert the single `app_user` row (timezone, telegram chat id, times).
- [ ] Scaffold the Next.js app in `apps/web`; deploy a hello-world to Vercel.
- [ ] Put all secrets from `.env.example` into Vercel env vars.

## Phase 1 — The capture loop (MVP core) ⭐

The one loop that makes this a product.

- [ ] Telegram bot via @BotFather; set webhook → `/api/telegram/webhook`.
- [ ] Webhook: verify secret header + owner chat id; reject everyone else.
- [ ] Download the voice file → upload to Storage → insert `raw_capture`.
- [ ] `transcribe.ts`: OpenAI `gpt-4o-transcribe` → transcript.
- [ ] `categorize.ts` + `prompts.ts`: Claude → validated `items[]`.
- [ ] Persist items; set capture `status='processed'`.
- [ ] Reply in Telegram: "✅ Logged N items: …".
- [ ] Handle text messages too (skip transcription).

**Done = you can talk to the bot and see structured rows appear in Postgres.**

## Phase 2 — Read surface (web dashboard v1)

- [ ] Supabase Auth (magic link); lock the dashboard to your email.
- [ ] **Open Points** panel (`v_open_points`) with one-tap "done".
- [ ] **Reflection** feed: learnings / successes / failures.
- [ ] Top-metrics strip (open count, closed today, deadlines ≤7d).

## Phase 3 — The agent (daily accountability)

- [ ] `/api/cron/closing-reminder` + `/api/cron/morning-briefing`.
- [ ] Timezone gate + `daily_briefings` idempotency.
- [ ] Claude briefing prompts (Opus); send via Telegram; log to `agent_messages`.
- [ ] `vercel.json` cron entries; verify one send per day.

## Phase 4 — Habits & manual input

- [ ] Habit definitions UI; habit grid + heatmap; one-tap check-in.
- [ ] Categorizer emits `habit` items → `habit_logs` upserts; streak calc.
- [ ] Manual web entry form (secondary input path) + item editing (status/priority/due).

## Phase 5 — Trends & continuous improvement

- [ ] Weekly rollups: completion rate, wins/failures ratio, habit adherence %.
- [ ] History view with date/tag filters.
- [ ] Completion-rate line chart + habit heatmap.

## Phase 6 — Robustness & reach (as needed)

- [ ] Async processing queue (QStash or `pg_cron`) + retry on transcription/categorization failure.
- [ ] Re-categorize action (re-run Claude on a `raw_capture` after prompt tweaks).
- [ ] Native mobile via **Expo** (reuses API + types): in-app voice capture, push notifications.
- [ ] Optional: expose DB to Claude as **MCP tools** so the agent reads/writes context itself (gated by confirmation).
- [ ] Optional: WhatsApp channel behind the same intake layer.

---

## What the MVP explicitly is

The MVP is **Phase 1 + a thin slice of Phase 2 + Phase 3**:

> Speak a note → it's transcribed, categorized, and stored → you can see your
> open points on the web → Claude closes your day and briefs your morning in
> Telegram.

Everything else (habits UI, trends, native app, queues) is reporting and
hardening layered on top of the data that loop already produces. Build the loop
first; resist starting with the dashboard.
