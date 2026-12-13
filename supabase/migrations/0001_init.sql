-- 0001_init: base extensions + a tiny meta table that proves the migration pipeline works.

create extension if not exists pgcrypto with schema extensions;
-- Scheduled jobs (Phase 8: check overdue operations every 15 minutes).
create extension if not exists pg_cron with schema pg_catalog;

create table if not exists public.app_meta (
  key        text primary key,
  value      text not null,
  updated_at timestamptz not null default now()
);

-- RLS on every table (CLAUDE.md). No policies yet: only the server (secret key) can read it.
alter table public.app_meta enable row level security;

insert into public.app_meta (key, value)
values ('schema_phase', '0')
on conflict (key) do update set value = excluded.value, updated_at = now();
