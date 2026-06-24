# Architecture

Personal, **single-user**, voice-first tracking & continuous-improvement
platform with a Claude agent that runs your daily close and morning open.

This document covers the six design areas: repository architecture, Claude
agent integration, the voice pipeline, the dashboard, the tech stack, and the
implementation roadmap. Decisions already locked in: **Telegram** for messaging,
**Vercel + Supabase** (managed & cheap) for hosting.

---

## 1. System overview

```
                 ┌──────────────────────────────────────────────────────┐
                 │                   Telegram (you only)                 │
                 │   voice note / text  ▲ closing reminder + briefing    │
                 └─────────┬────────────┴───────────────────────────────┘
                           │ webhook                       ▲ sendMessage
                           ▼                               │
   ┌───────────────────────────────────────────────────────────────────┐
   │                      Next.js on Vercel (apps/web)                   │
   │                                                                     │
   │  /api/telegram/webhook  ──►  download audio ──► upload to Storage   │
   │        │                                                            │
   │        ▼                                                            │
   │  ingest: insert raw_capture (status=pending)                       │
   │        │                                                            │
   │        ▼                                                            │
   │  process: transcribe (OpenAI) ──► categorize (Claude) ──► items[]   │
   │                                                                     │
   │  /api/cron/closing-reminder  ─┐                                     │
   │  /api/cron/morning-briefing  ─┴► query items ─► Claude ─► Telegram   │
   │                                                                     │
   │  Web UI (dashboard, manual entry)  ◄── reads via server handlers    │
   └───────────────────────────────┬───────────────────────────────────┘
                                    ▼
              ┌──────────────────────────────────────────────┐
              │  Supabase: Postgres + Storage(audio) + Auth   │
              └──────────────────────────────────────────────┘
```

Everything server-side lives in **one Next.js deployment**. There is no separate
worker service for the MVP — Vercel Cron triggers the scheduled endpoints, and
capture processing runs inline (with an async fallback; see §3). This is the
single biggest simplicity win: one repo, one deploy, one set of env vars.

---

## 2. Repository architecture

### Folder structure

```
.
├── docs/                       design (this file, agent, roadmap)
├── supabase/
│   └── schema.sql              the data model — source of truth
└── apps/
    └── web/                    Next.js App Router project
        ├── app/
        │   ├── (dashboard)/    UI routes: dashboard, items, habits, history
        │   └── api/
        │       ├── telegram/webhook/route.ts
        │       ├── captures/process/route.ts
        │       └── cron/
        │           ├── closing-reminder/route.ts
        │           └── morning-briefing/route.ts
        └── lib/
            ├── types.ts        shared domain types (mirror schema enums)
            ├── supabase.ts     server + browser clients
            ├── transcribe.ts   audio → text
            ├── categorize.ts   text → items[] (Claude)
            ├── prompts.ts      categorization + briefing prompts
            └── telegram.ts     send/receive helpers
```

**Why a single `apps/web` instead of separate `api/` + `frontend/` services?**
For a single user at low volume, splitting them adds deploys, CORS, and shared-
type drift for zero benefit. Next.js route handlers *are* the backend. Keep the
`apps/` nesting so adding a native `apps/mobile` (Expo) later is a folder, not a
restructure.

### Data model (two layers)

The schema (`supabase/schema.sql`) deliberately separates:

1. **`raw_captures`** — exactly what arrived (audio path + transcript). Treated
   as near-immutable. Lets you re-run categorization after improving prompts,
   and audit how things were classified.
2. **`items`** — the categorized, queryable atoms the dashboard reads. One
   capture can yield several items ("bought milk, learned X, still waiting on Y"
   → 3 items).

Supporting tables: `habits` + `habit_logs` (time-series check-ins),
`daily_briefings` (generated closing/morning messages, idempotent per day),
`agent_messages` (audit log), `app_user` (the single owner's settings).

**Simple vs. scalable tradeoff:** the simplest model would be a single `entries`
table with a `type` column and a JSON blob. It's tempting but it makes the
dashboard queries (open vs. closed, habit streaks, due-soon) awkward and
un-indexable. The two-layer model above is still only ~6 tables, indexes the
fields the dashboard actually filters on, and won't need a rewrite. That's the
right altitude for a personal system: structured enough to query, small enough
to hold in your head.

### API endpoints (MVP)

| Method | Route | Purpose | Auth |
| --- | --- | --- | --- |
| POST | `/api/telegram/webhook` | Receive Telegram updates; ingest capture | Telegram secret header + owner chat-id check |
| POST | `/api/captures/process` | Transcribe + categorize a pending capture | `CRON_SECRET` (internal) |
| GET/POST | `/api/cron/closing-reminder` | Build & send nightly close | `CRON_SECRET` |
| GET/POST | `/api/cron/morning-briefing` | Build & send morning briefing | `CRON_SECRET` |
| GET | `/api/items` | List/filter items for the dashboard | Supabase Auth session |
| PATCH | `/api/items/:id` | Update status/priority/due date | Supabase Auth session |
| POST | `/api/items` | Manual web entry (secondary input path) | Supabase Auth session |
| GET | `/api/habits` / POST `/api/habits/:id/log` | Habit list + check-in | Supabase Auth session |

---

## 3. Voice processing pipeline

```
Telegram voice note (.oga/OPUS)
   │  webhook delivers file_id
   ▼
1. Verify  → secret header matches, chat_id == owner
2. Fetch   → getFile → download bytes → upload to Supabase Storage (voice-notes/)
3. Ingest  → insert raw_captures(status='pending', audio_path)  ── return 200 fast
   │
   ▼ (kick off processing — see "sync vs async" below)
4. Transcribe → OpenAI gpt-4o-transcribe(audio) → transcript
5. Categorize → Claude(transcript) → [{category, title, details, due_date, ...}]
6. Persist    → insert items[]; raw_captures.status='processed'
7. Ack        → Telegram reply: "✅ Logged 3 items: 1 task, 1 deadline, 1 learning"
```

**Transcription choice.** Use **OpenAI `gpt-4o-transcribe`** (Whisper-class):
cheapest practical option (~$0.006/min range), great accuracy, handles
multilingual, single HTTP call. **Deepgram** is the drop-in alternative if you
want word-level timestamps or lower latency at scale — not needed for one user.
Avoid self-hosting Whisper: GPU ops cost more than the API ever will here.

**Categorization logic.** A single Claude call with a structured-output schema
(see `lib/prompts.ts`). The prompt instructs Claude to split the transcript into
atomic items and assign each a `category`, `title`, optional `details`,
`due_date` (resolved from natural language like "by Friday" using the user's
timezone), `priority`, and a `confidence`. Use the **cheaper model**
(`claude-haiku-4-5`) for this high-volume step; reserve Opus for briefings.
Rules baked into the prompt:
- "complicated/hard/multi-step" cues → `complicated_task`.
- past-tense completion ("finished", "shipped", "did") → `completed_task` or `success`.
- "still need to / waiting on / blocked" → `pending`.
- "learned / realized / TIL" → `learning`; "messed up / failed / should have" → `failure`.
- habit mentions matched against active `habits` rows → emit a `habit` item + `habit_logs` upsert.
- low confidence (< 0.5) → `note`, surfaced in the UI for one-tap re-categorization.

**Where data is stored.** Audio bytes → Supabase Storage (private bucket).
Transcript + items → Postgres. Never store secrets in the audio path; the bucket
is private and served via signed URLs only inside the authenticated dashboard.

**Sync vs. async processing.** Telegram expects a webhook response within
seconds. Two viable patterns:
- **MVP (simplest):** in the webhook, ingest the capture and return 200, then
  `fetch()` your own `/api/captures/process` without awaiting (fire-and-forget)
  — or run transcription inline since a 10–30s voice note transcribes well
  within Vercel's function timeout. Reply with the ack when done.
- **Phase 2 (robust):** push the capture id onto a queue (Supabase + `pg_cron`,
  or QStash) and process out-of-band so a transcription failure can retry
  without blocking. The `status` column on `raw_captures` already models this.

---

## 4. Claude agent integration

Full detail (prompts, exact timing, payloads) is in
[`CLAUDE_AGENT.md`](CLAUDE_AGENT.md). Summary:

**How Claude connects.** Claude is invoked **server-side via the Anthropic API**
from the cron route handlers and the categorizer — it does not hold a standing
connection or directly touch the database. The route handler is the trust
boundary: it queries Postgres, hands Claude a compact JSON snapshot, gets text
back, and sends it to Telegram. (A future option is exposing the DB to Claude as
**MCP tools** so it can pull its own context and write items back; overkill for
the MVP but a clean upgrade path.)

**What it reads / writes.**
- *Reads:* yesterday's items (grouped by category), open points carried over,
  habit logs + streaks, upcoming deadlines.
- *Writes:* the generated message text into `daily_briefings`, an audit row into
  `agent_messages`. It does **not** mutate `items` directly in the MVP — it can
  *suggest* ("close these 3 stale tasks?") and you confirm in Telegram/web.

**Timing.** Vercel Cron can't do per-user timezones, so schedule the cron in UTC
at a fixed cadence (e.g. every 30 min) and let the handler check whether the
current time matches the user's `closing_time` / `morning_time` in
`USER_TIMEZONE`. Idempotency comes from the `unique(briefing_date, type)`
constraint on `daily_briefings` — if a briefing for today already exists, the
handler no-ops. This makes retries and overlapping cron fires safe.

- **Closing reminder (~21:30 local):** "Here's what you logged today: 4 done, 2
  still open, 1 deadline tomorrow. Anything to close out before I wrap the day?"
- **Morning briefing (~07:30 local):** built from yesterday — top tasks for
  today, deadlines approaching, a learning to carry forward, a win to build on,
  a failure framed as a lesson, and habit status/streaks.

---

## 5. Dashboard specification

A single-user dashboard optimized for "what's open, how am I trending."

**Top metrics (the strip):**
- Open points count (tasks + pending + deadlines not done).
- Closed today / this week (throughput).
- Deadlines in next 7 days (with overdue highlighted).
- Habit streaks (current streak per active habit).
- Wins vs. failures this week (a simple ratio + sparkline).

**Primary panels:**
1. **Open Points** — the `v_open_points` view: tasks, complicated tasks,
   deadlines, pending — sorted by due date then priority. One-tap "done".
2. **Today / This Week timeline** — items by `source_date`.
3. **Habits** — grid of active habits × last N days, streak counters, one-tap check-in.
4. **Reflection** — learnings, successes, failures as a reviewable feed (the raw
   material for continuous improvement). Filter by tag/date.
5. **History / Trends** — weekly aggregates: completion rate, wins/failures,
   habit adherence %, learnings logged. The continuous-improvement view.

**Aggregation.** Most panels are direct indexed queries. Trends are cheap
`group by date_trunc('week', source_date)` rollups — at one-user volume you do
not need a separate analytics store or materialized views. If history ever feels
slow, add a nightly materialized view; don't build it up front.

**Visualization.** Keep it boring and legible: count cards, a habit heatmap
(GitHub-contributions style), one line chart for completion rate over time, and
lists. Charts via a lightweight lib (Recharts / visx). Resist dashboards-for-
their-own-sake; the highest-value surface is the **Open Points list** and the
**morning briefing in Telegram**, not graphs.

---

## 6. Tech stack — what and why

| Layer | Choice | Why |
| --- | --- | --- |
| Web + API | **Next.js (App Router) on Vercel** | One deploy for UI, bot webhook, and cron. PWA gives installable mobile for free. Generous hobby tier. |
| Mobile | **PWA now**, Expo/React Native later | Single user → app-store overhead isn't worth it for the MVP. Expo reuses the same API + types when you want native voice capture / push. |
| Database | **Supabase Postgres** | Relational model fits the dashboard queries; free tier ample for one user; Storage + Auth in the same product. |
| File storage | **Supabase Storage** | Private bucket for audio, signed URLs, no extra vendor. |
| Auth | **Supabase Auth** (magic link) | One user → magic-link is the least-friction login for the web dashboard. |
| Transcription | **OpenAI `gpt-4o-transcribe`** | Cheapest reliable hosted STT; one call; multilingual. Deepgram = alt. |
| Categorization | **Claude `claude-haiku-4-5`** | Fast/cheap structured classification at capture volume. |
| Briefings/agent | **Claude `claude-opus-4-8`** | Quality matters for the daily messages you actually read. |
| Messaging | **Telegram Bot API** | Free, no business verification, trivial voice-file handling, supports rich replies. |
| Scheduling | **Vercel Cron** | Built into the platform; no extra service. |

**Cost sanity check (one user):** Vercel hobby + Supabase free tiers cover it;
the only metered spend is transcription (~cents/day) and Claude calls (a few
briefings + N categorizations daily). Realistically **a few dollars a month**.

---

## 7. Implementation roadmap (summary)

Full breakdown in [`ROADMAP.md`](ROADMAP.md).

**MVP (the spine, end-to-end):**
1. Supabase project + schema + `app_user` row + `voice-notes` bucket.
2. Telegram bot + webhook → ingest capture → store audio.
3. Transcribe → categorize → write items → ack in Telegram.
4. Minimal web dashboard: Open Points list + Reflection feed (read-only first).
5. Two cron endpoints: closing reminder + morning briefing via Claude.

**Then:** manual web entry + item editing → habit tracking UI → trends/history
→ async queue + retries → native mobile (Expo) + push → optional MCP tools so
Claude can read/write the DB itself.

**Guiding principle:** ship the voice → transcribe → categorize → Telegram-ack
loop first. That single loop is the product; everything else is reporting on top
of the data it produces.
