-- ════════════════════════════════════════════════════════════════════════
-- Productivity_App — database schema (Postgres / Supabase)
-- Single-user personal tracking + continuous-improvement platform.
--
-- Apply with:  supabase db reset            (local)
--          or: paste into Supabase SQL editor (hosted)
--
-- Design notes:
--   * Single-user system → no per-row owner_id; one row in `app_user`.
--     RLS is still enabled so the anon key can't read raw data; all writes
--     go through the service-role key on the server.
--   * Two-layer model:
--       raw_captures  = exactly what came in (audio + transcript), immutable-ish
--       items         = the categorized, queryable units the dashboard reads
--     Keeping them separate means you can re-run categorization without losing
--     the original, and audit how Claude classified things.
-- ════════════════════════════════════════════════════════════════════════

create extension if not exists "pgcrypto";   -- gen_random_uuid()

-- ── Enums ────────────────────────────────────────────────────────────────
-- The categories captured info is auto-sorted into.
do $$ begin
  create type item_category as enum (
    'task',             -- something to do
    'complicated_task', -- a task flagged as complex / multi-step
    'deadline',         -- date-bound commitment
    'pending',          -- open point / waiting-on / unresolved
    'completed_task',   -- done (captured as already-done)
    'learning',         -- something learned
    'success',          -- a win / achievement
    'failure',          -- a miss / mistake to learn from
    'habit',            -- a habit check-in (links to habits table)
    'note'              -- uncategorizable / freeform
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type item_status as enum ('open', 'done', 'closed', 'archived');
exception when duplicate_object then null; end $$;

do $$ begin
  create type capture_source as enum ('telegram', 'web', 'api');
exception when duplicate_object then null; end $$;

do $$ begin
  create type capture_input as enum ('voice', 'text');
exception when duplicate_object then null; end $$;

do $$ begin
  create type capture_status as enum ('pending', 'processing', 'processed', 'failed');
exception when duplicate_object then null; end $$;

do $$ begin
  create type briefing_type as enum ('closing', 'morning');
exception when duplicate_object then null; end $$;

-- ── app_user: the single owner (settings live here) ──────────────────────
create table if not exists app_user (
  id              uuid primary key default gen_random_uuid(),
  display_name    text,
  timezone        text not null default 'Europe/Madrid',
  telegram_chat_id text,
  closing_time    time not null default '21:30',
  morning_time    time not null default '07:30',
  created_at      timestamptz not null default now()
);

-- ── raw_captures: every inbound message, verbatim ────────────────────────
create table if not exists raw_captures (
  id           uuid primary key default gen_random_uuid(),
  source       capture_source not null,
  input_type   capture_input  not null,
  audio_path   text,                       -- Supabase Storage path (voice only)
  transcript   text,                       -- filled after transcription
  raw_text     text,                       -- original text (text input)
  status       capture_status not null default 'pending',
  error        text,
  created_at   timestamptz not null default now(),
  processed_at timestamptz
);
create index if not exists idx_captures_status  on raw_captures(status);
create index if not exists idx_captures_created on raw_captures(created_at desc);

-- ── items: categorized, queryable units (what the dashboard reads) ───────
create table if not exists items (
  id           uuid primary key default gen_random_uuid(),
  capture_id   uuid references raw_captures(id) on delete set null,
  category     item_category not null,
  title        text not null,
  details      text,
  status       item_status not null default 'open',
  priority     smallint,                   -- 1 (high) .. 5 (low), nullable
  due_date     date,                       -- for tasks/deadlines
  completed_at timestamptz,
  tags         text[] not null default '{}',
  confidence   real,                       -- categorizer confidence 0..1
  source_date  date not null default (now() at time zone 'utc')::date, -- the "day" this belongs to
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index if not exists idx_items_category    on items(category);
create index if not exists idx_items_status      on items(status);
create index if not exists idx_items_source_date on items(source_date desc);
create index if not exists idx_items_due_date    on items(due_date);
create index if not exists idx_items_tags        on items using gin(tags);

-- ── habits: definitions ──────────────────────────────────────────────────
create table if not exists habits (
  id         uuid primary key default gen_random_uuid(),
  name       text not null,
  cadence    text not null default 'daily',  -- 'daily' | 'weekly'
  target     int  not null default 1,        -- e.g. times per cadence period
  active     boolean not null default true,
  created_at timestamptz not null default now()
);

-- ── habit_logs: one check-in per habit per day ───────────────────────────
create table if not exists habit_logs (
  id         uuid primary key default gen_random_uuid(),
  habit_id   uuid not null references habits(id) on delete cascade,
  log_date   date not null,
  status     text not null default 'done',   -- 'done' | 'partial' | 'skipped'
  note       text,
  created_at timestamptz not null default now(),
  unique (habit_id, log_date)
);
create index if not exists idx_habit_logs_date on habit_logs(log_date desc);

-- ── daily_briefings: Claude's generated closing + morning messages ───────
create table if not exists daily_briefings (
  id         uuid primary key default gen_random_uuid(),
  briefing_date date not null,
  type       briefing_type not null,
  content    text not null,                  -- the message text sent to the user
  data       jsonb,                          -- structured snapshot used to build it
  sent_at    timestamptz,
  channel    text default 'telegram',
  created_at timestamptz not null default now(),
  unique (briefing_date, type)
);
create index if not exists idx_briefings_date on daily_briefings(briefing_date desc);

-- ── agent_messages: audit log of everything the agent sent/received ──────
create table if not exists agent_messages (
  id          uuid primary key default gen_random_uuid(),
  direction   text not null,                 -- 'outbound' | 'inbound'
  channel     text not null default 'telegram',
  content     text,
  meta        jsonb,
  created_at  timestamptz not null default now()
);

-- ── updated_at trigger for items ─────────────────────────────────────────
create or replace function set_updated_at() returns trigger as $$
begin
  new.updated_at = now();
  return new;
end; $$ language plpgsql;

drop trigger if exists trg_items_updated on items;
create trigger trg_items_updated before update on items
  for each row execute function set_updated_at();

-- ── Convenience view: the dashboard's "open points" feed ─────────────────
create or replace view v_open_points as
  select * from items
  where status = 'open'
    and category in ('task','complicated_task','deadline','pending')
  order by coalesce(due_date, '9999-12-31'), priority nulls last, created_at;

-- ── Row-Level Security ───────────────────────────────────────────────────
-- Single-user: lock everything to server-side service role. The browser uses
-- the anon key only via authenticated Supabase Auth session (add policies
-- when you wire real auth). For the MVP, the web app reads through server
-- route handlers using the service-role key, so default-deny is fine.
alter table app_user        enable row level security;
alter table raw_captures    enable row level security;
alter table items           enable row level security;
alter table habits          enable row level security;
alter table habit_logs      enable row level security;
alter table daily_briefings enable row level security;
alter table agent_messages  enable row level security;
-- (No permissive policies = anon key denied. Service-role key bypasses RLS.)
