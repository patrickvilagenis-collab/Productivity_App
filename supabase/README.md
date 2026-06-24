# Supabase setup

This folder holds the database schema — the single source of truth for the
data model. See [`../docs/ARCHITECTURE.md`](../docs/ARCHITECTURE.md) for why the
model is split into `raw_captures` (verbatim input) and `items` (categorized,
queryable units).

## Apply the schema

**Hosted (fastest for MVP):**
1. Create a project at [supabase.com](https://supabase.com).
2. Open **SQL Editor**, paste the contents of [`schema.sql`](schema.sql), run it.
3. **Project Settings → API**: copy the URL, `anon` key, and `service_role` key into `.env.local`.
4. **Storage → Create bucket** named `voice-notes` (private). This is where raw audio lands.

**Local (Supabase CLI):**
```bash
supabase init
supabase start
supabase db reset            # applies schema.sql via migrations
```
To version future changes, move `schema.sql` into `supabase/migrations/` as
timestamped files (`supabase migration new <name>`).

## Seed the single user

After applying the schema, insert your one `app_user` row:

```sql
insert into app_user (display_name, timezone, telegram_chat_id, closing_time, morning_time)
values ('You', 'Europe/Madrid', '<your-telegram-chat-id>', '21:30', '07:30');
```

## Security model (single-user)

- All RLS is **default-deny**. The browser never touches raw tables directly in
  the MVP — the Next.js server route handlers read/write using the
  `service_role` key (which bypasses RLS) and never expose it to the client.
- When you add Supabase Auth (Phase 2), write per-table policies like
  `using (auth.uid() is not null)` since there's only one legitimate user.
- The Telegram webhook independently checks `TELEGRAM_OWNER_CHAT_ID` so only
  your account can submit captures.
