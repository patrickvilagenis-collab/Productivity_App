# Claude agent integration

How Claude plugs into the system, what it reads/writes, the prompts, and the
timing model. Pairs with §4 of [`ARCHITECTURE.md`](ARCHITECTURE.md).

---

## Connection model

Claude is called **server-side via the Anthropic API** from three places:

1. **Categorizer** (`lib/categorize.ts`) — every capture → structured items.
2. **Closing reminder** (`/api/cron/closing-reminder`) — nightly wrap-up.
3. **Morning briefing** (`/api/cron/morning-briefing`) — next-day open.

Claude never holds a standing connection and (in the MVP) never touches Postgres
directly. The **route handler is the trust boundary**: it runs the SQL, passes
Claude a compact JSON snapshot, receives text/JSON, and writes the result back.

> **Upgrade path — MCP tools.** Later you can expose the database to Claude as
> MCP tools (`get_open_items`, `create_item`, `close_item`, `log_habit`). Then a
> single agent turn can pull its own context and propose writes. Keep it gated
> behind confirmation so the agent suggests and you approve. Not needed for MVP.

---

## What Claude reads / writes

| Step | Reads | Writes |
| --- | --- | --- |
| Categorize | the transcript + list of active habit names | `items[]`, `habit_logs` upserts |
| Closing | today's items grouped by category; open carryover; deadlines | `daily_briefings(type='closing')`, `agent_messages` |
| Morning | yesterday's items; open points; habit streaks; upcoming deadlines | `daily_briefings(type='morning')`, `agent_messages` |

In the MVP the agent **does not mutate `items`**. It can *suggest* ("These 3
tasks are 5+ days old — close them?") and you confirm via a Telegram reply or in
the web UI. This keeps the agent from silently rewriting your record.

---

## Categorization prompt (shape)

Single call, structured output. See `lib/prompts.ts` for the live copy.

```
System: You are the capture-categorizer for a personal productivity log.
Split the user's note into atomic items. For each, return:
  category   one of: task | complicated_task | deadline | pending |
             completed_task | learning | success | failure | habit | note
  title      short imperative/declarative summary
  details    optional extra context
  due_date   ISO date if a deadline is stated/implied, resolved in {timezone}; else null
  priority   1..5 or null
  confidence 0..1
Rules:
  - "hard / complex / multi-step" → complicated_task
  - past-tense done ("finished/shipped/did") → completed_task or success
  - "still need to / waiting on / blocked" → pending
  - "learned / realized / TIL" → learning; "messed up / should have" → failure
  - if it names one of these habits {habit_names}, category=habit
  - confidence < 0.5 → category=note
Return JSON: { "items": [ ... ] }. Today is {today} ({timezone}).
```

Use `claude-haiku-4-5` here (volume + latency). Validate the JSON against the
`Item` shape in `lib/types.ts`; on parse failure, store the capture as a single
`note` item and flag it.

---

## Closing reminder

**Trigger:** Vercel Cron, evaluated against `closing_time` (default 21:30 local).

**Snapshot handed to Claude:**
```json
{
  "date": "2026-06-24",
  "completed": [ {"title": "..."} ],
  "still_open": [ {"title": "...", "category": "task", "due_date": "2026-06-26"} ],
  "deadlines_tomorrow": [ {"title": "..."} ],
  "habits_done": ["Read 30m"],
  "habits_missed": ["Gym"]
}
```

**Prompt intent:** warm, brief, accountability-oriented. Acknowledge wins, name
what's still open, flag tomorrow's deadlines, ask one closing question. Output is
plain text for Telegram (≤ ~6 lines). Example:

> 🌙 Good close. You finished 4 things today — nice work shipping the report.
> Still open: *call the bank*, *draft proposal* (due Thu). Gym slipped today.
> Anything you want to mark done before I wrap the day?

Persist to `daily_briefings(type='closing')`, send via Telegram, log to
`agent_messages`.

---

## Morning briefing

**Trigger:** Vercel Cron, evaluated against `morning_time` (default 07:30 local).

**Snapshot handed to Claude** (built from *yesterday* + open state):
```json
{
  "today": "2026-06-25",
  "top_tasks": [ {"title": "...", "priority": 1} ],
  "deadlines_next_7d": [ {"title": "...", "due_date": "2026-06-26"} ],
  "open_points": [ {"title": "..."} ],
  "yesterday_learning": "Realized batching captures saves time",
  "yesterday_success": "Shipped the report",
  "yesterday_failure": "Skipped gym again",
  "habits": [ {"name": "Read 30m", "streak": 5}, {"name": "Gym", "streak": 0} ]
}
```

**Prompt intent:** personalized, motivating, actionable. Lead with the 1–3
things that matter today, surface approaching deadlines, carry one learning
forward, reinforce a win, reframe a failure as a lever, and nudge the at-risk
habit. Plain text for Telegram. Example:

> ☀️ Morning. Top 3 today: **draft proposal** (due tomorrow), call the bank,
> review PRs. Yesterday's win: you shipped the report — keep that momentum.
> Lesson carried forward: batching captures saved you time. 🔥 Reading streak: 5
> days. Gym's at 0 — want to lock a time today?

Persist to `daily_briefings(type='morning')`, send via Telegram, log it.

---

## Timing & idempotency

- Vercel Cron runs in **UTC** and can't express per-user local times, so run the
  two cron routes on a coarse cadence (e.g. every 30 min) and have each handler
  compute the user's local time from `USER_TIMEZONE` and fire only inside the
  target window.
- **Idempotency:** `daily_briefings` has `unique(briefing_date, type)`. Each
  handler first checks "does today's briefing of this type exist?" → if yes,
  no-op. Overlapping cron fires and retries are therefore safe.
- Suggested `vercel.json`:
  ```json
  {
    "crons": [
      { "path": "/api/cron/closing-reminder", "schedule": "*/30 * * * *" },
      { "path": "/api/cron/morning-briefing", "schedule": "*/30 * * * *" }
    ]
  }
  ```
  (Both run often; the timezone gate + idempotency key ensure exactly one send.)

- All cron routes require the `CRON_SECRET` in the `Authorization` header so they
  can't be triggered by anyone but Vercel/you.
