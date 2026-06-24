# Productivity_App

A **single-user**, voice-first personal tracking and continuous-improvement
platform with a **Claude agent** that sends a nightly closing reminder and a
personalized morning briefing.

You speak a voice note into Telegram → it gets transcribed, auto-categorized,
and logged → a web dashboard shows your open points, wins, failures, learnings,
and habits over time → Claude closes your day and opens the next one for you.

---

## What it does

| Function | How |
| --- | --- |
| **Voice-first capture** | Send a voice note (or text) to a Telegram bot. It is transcribed and auto-sorted into tasks, deadlines, pending items, completed items, learnings, wins, failures, and habits — no manual tagging. |
| **Daily accountability** | A scheduled Claude agent sends a **nightly closing reminder** ("what got done / what's still open?") and a **morning briefing** built from yesterday's data. |
| **Continuous improvement** | A web dashboard aggregates everything over time: open vs. closed, habit streaks, wins, failures, and learnings. |

## Access points

- **Web app** (primary) — Next.js PWA on Vercel; installable on mobile, no separate app store build needed for the MVP.
- **Telegram bot** — voice/text capture and where Claude's daily messages land.
- **Mobile** — the PWA covers iOS/Android for the MVP; a native Expo app is a Phase-3 option (see [`docs/ROADMAP.md`](docs/ROADMAP.md)).

## Tech stack (chosen for low cost + low ops)

- **Frontend / API:** Next.js (App Router) on **Vercel** — UI, Telegram webhook, and cron endpoints all in one deploy.
- **Database / storage / auth:** **Supabase** (Postgres + Storage for audio + Auth).
- **Transcription:** OpenAI `gpt-4o-transcribe` (Whisper-class). Deepgram is the drop-in alternative.
- **Categorization + agent:** **Claude API** (`claude-opus-4-8` for briefings, a cheaper tier for bulk categorization).
- **Scheduling:** Vercel Cron → secured route handlers.

## Repository layout

```
.
├── README.md                  ← you are here
├── docs/
│   ├── ARCHITECTURE.md        ← full system design (read this first)
│   ├── CLAUDE_AGENT.md        ← agent integration, prompts, timing
│   └── ROADMAP.md             ← MVP scope and phased plan
├── supabase/
│   ├── schema.sql             ← database schema (single source of truth)
│   └── README.md              ← how to apply it
├── apps/
│   └── web/                   ← Next.js app: UI + API routes + cron + bot webhook
│       ├── README.md
│       ├── app/api/…          ← stub route handlers
│       └── lib/…              ← transcription, categorization, types
└── .env.example               ← every secret the system needs
```

## Quick start (once you start building)

1. Read [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) end to end.
2. Create a Supabase project; run [`supabase/schema.sql`](supabase/schema.sql).
3. Create a Telegram bot via [@BotFather](https://t.me/BotFather); copy the token.
4. Copy `.env.example` → `.env.local` and fill in keys.
5. Deploy `apps/web` to Vercel; point the Telegram webhook at `/api/telegram/webhook`.
6. Add Vercel Cron entries for the closing reminder and morning briefing.

> The app under `apps/web` is a **complete, building Next.js 14 project**
> (capture loop, dashboard, auth, cron briefings). Add real credentials and the
> Supabase schema to bring it to life — see [`apps/web/README.md`](apps/web/README.md)
> and the build order in [`docs/ROADMAP.md`](docs/ROADMAP.md).
