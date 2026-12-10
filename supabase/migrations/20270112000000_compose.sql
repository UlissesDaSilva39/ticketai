-- GRID Compose Room: instrumental tracks built from parts (melody, chords, bass, drums…).
-- A compose track is a Writers Room song (so splits, agreements, invites and licensing are shared)
-- with track settings, parts that play together, and notes pinned to exact bars.
-- Only adds tables and columns; nothing is dropped or deleted. Safe to run more than once.

-- 1) Which songs are compose tracks, and their settings.
create table if not exists public.compose_tracks (
  song_id       uuid primary key references public.writer_songs (id) on delete cascade,
  meter         smallint not null default 4 check (meter between 2 and 12),   -- beats per bar
  parts_wanted  text[] not null default '{}',
  created_at    timestamptz not null default now()
);
alter table public.compose_tracks enable row level security;

-- 2) The parts. Replacing a part adds a new version and keeps the old one.
create table if not exists public.compose_parts (
  id           uuid primary key default gen_random_uuid(),
  song_id      uuid not null references public.writer_songs (id) on delete cascade,
  uploader_id  uuid references auth.users (id) on delete set null,
  part         text not null check (part in ('melody', 'chords', 'bass', 'drums', 'guitar', 'accompaniment', 'vocals', 'fx', 'full_mix')),
  title        text not null check (char_length(title) between 1 and 120),
  file_path    text not null check (char_length(file_path) <= 300),           -- private writer-demos bucket
  version      integer not null default 1 check (version between 1 and 999),
  replaces_id  uuid references public.compose_parts (id) on delete set null,
  is_current   boolean not null default true,
  removed      boolean not null default false,
  created_at   timestamptz not null default now()
);
create index if not exists compose_parts_song_idx on public.compose_parts (song_id, is_current, created_at);
alter table public.compose_parts enable row level security;

-- 3) Notes pinned to a bar and beat (optionally on one part).
alter table public.writer_song_notes add column if not exists bar integer check (bar is null or bar between 1 and 9999);
alter table public.writer_song_notes add column if not exists beat smallint check (beat is null or beat between 1 and 12);
alter table public.writer_song_notes add column if not exists part_id uuid references public.compose_parts (id) on delete set null;

-- No policies: only GRID's server reads and writes these, after checking the member is in the track.

-- Quick check: two rows, rls = true
select relname as table_name, relrowsecurity as rls from pg_class
where relnamespace = 'public'::regnamespace and relname in ('compose_tracks', 'compose_parts');
