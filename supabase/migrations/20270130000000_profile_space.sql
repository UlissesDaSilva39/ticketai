-- ============================================================
-- Profile "My space": theme, status line, profile song, Top 8 and a moderated Wall.
-- Safe to run more than once. Creates and widens only; no data is changed or deleted.
-- Server-only tables (RLS on, no policies): GRID's server reads and writes them.
-- ============================================================
begin;

create table if not exists public.profile_space (
  user_id      uuid primary key references auth.users (id) on delete cascade,
  theme        text not null default 'grid' check (theme in ('grid', 'neon', 'ocean', 'sunset', 'midnight', 'forest')),
  status       text check (status is null or char_length(status) <= 100),
  song_post_id uuid,
  top8         jsonb not null default '[]'::jsonb,
  wall_on      boolean not null default true,
  updated_at   timestamptz not null default now()
);
alter table public.profile_space enable row level security;

create table if not exists public.profile_wall (
  id         uuid primary key default gen_random_uuid(),
  owner_id   uuid not null references auth.users (id) on delete cascade,
  author_id  uuid not null references auth.users (id) on delete cascade,
  body       text not null check (char_length(body) between 1 and 280),
  created_at timestamptz not null default now(),
  -- Taken down by the owner, the writer (their id) or the GRID team (empty). Kept for reports.
  removed_at timestamptz,
  removed_by uuid
);
create index if not exists profile_wall_owner_idx on public.profile_wall (owner_id, created_at desc);
alter table public.profile_wall enable row level security;

-- Wall posts can be reported (every earlier value is still allowed, including 'licence').
alter table public.content_reports drop constraint if exists content_reports_target_type_check;
alter table public.content_reports add constraint content_reports_target_type_check
  check (target_type in ('post', 'comment', 'profile', 'listing', 'gear', 'event', 'message', 'review', 'licence', 'wall'));

commit;
