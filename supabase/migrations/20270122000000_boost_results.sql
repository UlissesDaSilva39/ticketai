-- GRID Boost upgrade: real results (views and clicks), end-of-boost reports, refunds of unused days.
-- Safe to run more than once. Only adds a table and columns; never drops or deletes data.

-- 1) Views and clicks on boosted items. One row per viewer per boost per day and type,
--    so a view is counted once a day per person (viewer = member id, or a daily hash for visitors).
create table if not exists public.boost_events (
  boost_id   uuid not null references public.boosts (id) on delete cascade,
  type       text not null check (type in ('view', 'click')),
  viewer     text not null check (char_length(viewer) between 8 and 80),
  day        date not null default current_date,
  created_at timestamptz not null default now(),
  primary key (boost_id, type, viewer, day)
);
create index if not exists boost_events_boost_idx on public.boost_events (boost_id, type);
alter table public.boost_events enable row level security;
-- No policies: only GRID's server reads and writes it.

-- 2) Results report sent, and refunds when a boosted item is removed early.
alter table public.boosts add column if not exists report_sent_at timestamptz;
alter table public.boosts add column if not exists refunded_pence integer not null default 0 check (refunded_pence >= 0);
alter table public.boosts add column if not exists refunded_at timestamptz;
alter table public.boosts add column if not exists ended_reason text check (ended_reason is null or char_length(ended_reason) <= 120);
create index if not exists boosts_report_idx on public.boosts (status, ends_at) where report_sent_at is null;
