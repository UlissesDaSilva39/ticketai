-- GRID Writers Room (W3): briefs ("music wanted") with pitches, and writer profiles
-- for the Find co-writers directory. New tables only; nothing existing is changed.
-- Safe to run more than once. Server-only access (RLS on, no policies).

create table if not exists public.writer_briefs (
  id                uuid primary key default gen_random_uuid(),
  poster_id         uuid not null references auth.users (id) on delete cascade,
  title             text not null check (char_length(title) between 5 and 120),
  company           text check (company is null or char_length(company) <= 120),
  description       text not null check (char_length(description) between 20 and 3000),
  use_type          text not null check (use_type in ('creator', 'commercial', 'sync', 'artist')),
  budget_min_pence  integer check (budget_min_pence is null or budget_min_pence between 0 and 10000000),
  budget_max_pence  integer check (budget_max_pence is null or budget_max_pence between 0 and 10000000),
  genres            text[] not null default '{}',
  deadline          date,
  status            text not null default 'open' check (status in ('open', 'closed')),
  terms_version     text not null,                 -- pitch terms the poster accepted (GRID-BRF-1.0)
  created_at        timestamptz not null default now()
);
create index if not exists writer_briefs_open_idx on public.writer_briefs (status, created_at desc);
create index if not exists writer_briefs_poster_idx on public.writer_briefs (poster_id, created_at desc);
alter table public.writer_briefs enable row level security;

create table if not exists public.writer_brief_pitches (
  id          uuid primary key default gen_random_uuid(),
  brief_id    uuid not null references public.writer_briefs (id) on delete cascade,
  song_id     uuid not null references public.writer_songs (id) on delete cascade,
  demo_id     uuid references public.writer_song_demos (id) on delete set null,
  pitcher_id  uuid not null references auth.users (id) on delete cascade,
  message     text check (message is null or char_length(message) <= 1000),
  status      text not null default 'sent' check (status in ('sent', 'shortlisted', 'declined')),
  created_at  timestamptz not null default now(),
  unique (brief_id, song_id)
);
create index if not exists writer_brief_pitches_brief_idx on public.writer_brief_pitches (brief_id, created_at desc);
create index if not exists writer_brief_pitches_pitcher_idx on public.writer_brief_pitches (pitcher_id, created_at desc);
alter table public.writer_brief_pitches enable row level security;

create table if not exists public.writer_profiles (
  user_id     uuid primary key references auth.users (id) on delete cascade,
  roles       text[] not null default '{}',
  genres      text[] not null default '{}',
  bio         text check (bio is null or char_length(bio) <= 500),
  open_to_cowrite boolean not null default true,
  hire_rate   text check (hire_rate is null or char_length(hire_rate) <= 80),   -- e.g. "Arrangements from £150"
  updated_at  timestamptz not null default now()
);
create index if not exists writer_profiles_open_idx on public.writer_profiles (open_to_cowrite, updated_at desc);
alter table public.writer_profiles enable row level security;
