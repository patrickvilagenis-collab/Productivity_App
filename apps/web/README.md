# apps/web — Next.js app

The single deployable: web dashboard **+** API route handlers (Telegram webhook,
capture processing, cron briefings). Deploys to Vercel.

> **Status: illustrative scaffolding.** The files under `app/api` and `lib` show
> the real shapes, signatures, and prompts but are **stubs** — they are not a
> runnable app yet. Build order is in [`../../docs/ROADMAP.md`](../../docs/ROADMAP.md).

## Bootstrapping the real app

```bash
# from apps/web
npx create-next-app@latest . --typescript --app --eslint
npm install @supabase/supabase-js @anthropic-ai/sdk openai
# then merge the stub files in app/api and lib into the generated project
```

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
