# apps/web — Next.js app

The single deployable: web dashboard **+** API route handlers (Telegram webhook,
capture processing, cron briefings). Deploys to Vercel.

> **Status: runnable.** This is a complete Next.js 14 app — it installs, builds,
> and type-checks. You still need to supply real credentials (Supabase, Claude,
> OpenAI, Telegram) in `.env.local` and apply the schema before it does anything.

## Run it

```bash
# from apps/web
npm install
cp ../../.env.example .env.local   # then fill in real values
npm run dev                        # http://localhost:3000

# one-time setup once env + Supabase schema are ready:
npm run seed            # create the single app_user + starter habits
npm run setup:webhook   # point Telegram at <NEXT_PUBLIC_APP_URL>/api/telegram/webhook
```

Sign in to the dashboard with `APP_PASSWORD`. Build for production with
`npm run build`.

## Layout

```
app/
  (dashboard)/            UI routes (dashboard, items, habits, history)
  api/
    telegram/webhook/route.ts    receive Telegram updates → ingest capture
    captures/process/route.ts    transcribe + categorize a pending capture
    cron/
      closing-reminder/route.ts  nightly close (Claude → Telegram)
      morning-briefing/route.ts  morning open (Claude → Telegram)
lib/
  types.ts        domain types (mirror supabase/schema.sql enums)
  supabase.ts     server (service-role) + browser clients
  transcribe.ts   audio bytes → transcript (OpenAI)
  categorize.ts   transcript → items[] (Claude, structured)
  prompts.ts      categorization + briefing prompt builders
  telegram.ts     getFile / download / sendMessage helpers
```

## Environment

All secrets come from the root [`.env.example`](../../.env.example). On Vercel,
set them as project env vars. Client-exposed values must be prefixed
`NEXT_PUBLIC_`; the service-role key and all API keys are server-only.
