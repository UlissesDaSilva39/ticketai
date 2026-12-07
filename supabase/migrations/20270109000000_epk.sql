-- GRID EPK upgrade: press kit extras the artist adds themselves, and EPK view stats.
-- New tables only; nothing existing is changed. Safe to run more than once.
-- Access: server-only (RLS on, no policies).

create table if not exists public.epk_press (
  user_id     uuid primary key references auth.users (id) on delete cascade,
  highlights  jsonb not null default '[]',   -- [{ text, url? }] up to 6, written by the artist
  photos      jsonb not null default '[]',   -- [https url] up to 6 press photos
  rider_url   text check (rider_url is null or (char_length(rider_url) <= 500 and rider_url ~ '^https://')),
  updated_at  timestamptz not null default now()
);
alter table public.epk_press enable row level security;

-- One row per viewer per day (anonymous visitors counted without an id).
create table if not exists public.epk_views (
  id           uuid primary key default gen_random_uuid(),
  owner_id     uuid not null references auth.users (id) on delete cascade,
  viewer_id    uuid references auth.users (id) on delete set null,
  viewer_role  text check (viewer_role is null or char_length(viewer_role) <= 40),
  day          date not null default current_date,
  created_at   timestamptz not null default now()
);
create index if not exists epk_views_owner_idx on public.epk_views (owner_id, created_at desc);
create unique index if not exists epk_views_once_a_day on public.epk_views (owner_id, viewer_id, day) where viewer_id is not null;
alter table public.epk_views enable row level security;
