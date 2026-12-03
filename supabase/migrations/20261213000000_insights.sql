-- Insights: daily snapshots of a member's public YouTube / Spotify numbers
-- (so growth can be shown), and saved AI monthly reports.
-- Safe to run more than once; creates only, never drops. Server-only (RLS on, no policies).

create table if not exists public.platform_stats (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  platform text not null check (platform in ('youtube', 'spotify')),
  captured_on date not null default current_date,
  name text,
  followers bigint,
  views bigint,
  videos integer,
  popularity smallint,
  url text,
  created_at timestamptz not null default now(),
  unique (user_id, platform, captured_on)
);
create index if not exists platform_stats_user_idx on public.platform_stats (user_id, platform, captured_on desc);
alter table public.platform_stats enable row level security;

create table if not exists public.insights_reports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  period_days smallint not null,
  content jsonb not null,
  created_at timestamptz not null default now()
);
create index if not exists insights_reports_user_idx on public.insights_reports (user_id, created_at desc);
alter table public.insights_reports enable row level security;
