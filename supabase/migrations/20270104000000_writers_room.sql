-- GRID Writers Room (W1): song rooms for co-writers, lyrics with version history,
-- notes, private demos, and split sheets that every writer signs.
-- New tables only; nothing existing is changed. Safe to run more than once.
--
-- Access: all reads and writes go through GRID's server (service key), which checks
-- room membership on every request. RLS is on with no policies, so the browser can't
-- read these tables directly.

create table if not exists public.writer_songs (
  id             uuid primary key default gen_random_uuid(),
  owner_id       uuid not null references auth.users (id) on delete cascade,
  title          text not null check (char_length(title) between 1 and 120),
  genre          text check (genre is null or char_length(genre) <= 40),
  bpm            integer check (bpm is null or bpm between 30 and 300),
  song_key       text check (song_key is null or char_length(song_key) <= 12),
  lyrics         text not null default '' check (char_length(lyrics) <= 20000),
  lyrics_version integer not null default 0,
  stage          text not null default 'writing' check (stage in ('writing', 'splits_agreed', 'registered', 'licensing')),
  archived       boolean not null default false,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index if not exists writer_songs_owner_idx on public.writer_songs (owner_id, updated_at desc);
alter table public.writer_songs enable row level security;

create table if not exists public.writer_song_members (
  song_id     uuid not null references public.writer_songs (id) on delete cascade,
  user_id     uuid not null references auth.users (id) on delete cascade,
  role        text not null default 'composer' check (role in ('composer', 'lyricist', 'topliner', 'arranger', 'producer', 'other')),
  status      text not null default 'invited' check (status in ('invited', 'active', 'declined', 'left')),
  invited_by  uuid references auth.users (id) on delete set null,
  created_at  timestamptz not null default now(),
  primary key (song_id, user_id)
);
create index if not exists writer_song_members_user_idx on public.writer_song_members (user_id, status);
alter table public.writer_song_members enable row level security;

create table if not exists public.writer_song_lyrics_history (
  id          uuid primary key default gen_random_uuid(),
  song_id     uuid not null references public.writer_songs (id) on delete cascade,
  version     integer not null,
  editor_id   uuid references auth.users (id) on delete set null,
  lyrics      text not null check (char_length(lyrics) <= 20000),
  created_at  timestamptz not null default now(),
  unique (song_id, version)
);
alter table public.writer_song_lyrics_history enable row level security;

create table if not exists public.writer_song_notes (
  id          uuid primary key default gen_random_uuid(),
  song_id     uuid not null references public.writer_songs (id) on delete cascade,
  author_id   uuid references auth.users (id) on delete set null,
  kind        text not null default 'note' check (kind in ('note', 'activity')),
  body        text not null check (char_length(body) between 1 and 2000),
  created_at  timestamptz not null default now()
);
create index if not exists writer_song_notes_song_idx on public.writer_song_notes (song_id, created_at desc);
alter table public.writer_song_notes enable row level security;

create table if not exists public.writer_song_demos (
  id           uuid primary key default gen_random_uuid(),
  song_id      uuid not null references public.writer_songs (id) on delete cascade,
  uploader_id  uuid references auth.users (id) on delete set null,
  title        text not null check (char_length(title) between 1 and 120),
  file_path    text not null check (char_length(file_path) <= 300),   -- private writer-demos bucket
  created_at   timestamptz not null default now()
);
create index if not exists writer_song_demos_song_idx on public.writer_song_demos (song_id, created_at desc);
alter table public.writer_song_demos enable row level security;

create table if not exists public.writer_split_sheets (
  id           uuid primary key default gen_random_uuid(),
  song_id      uuid not null references public.writer_songs (id) on delete cascade,
  version      integer not null,
  status       text not null default 'pending' check (status in ('pending', 'signed', 'superseded')),
  master_note  text check (master_note is null or char_length(master_note) <= 300),
  created_by   uuid references auth.users (id) on delete set null,
  created_at   timestamptz not null default now(),
  locked_at    timestamptz,
  unique (song_id, version)
);
alter table public.writer_split_sheets enable row level security;

create table if not exists public.writer_split_shares (
  id          uuid primary key default gen_random_uuid(),
  sheet_id    uuid not null references public.writer_split_sheets (id) on delete cascade,
  user_id     uuid not null references auth.users (id) on delete cascade,
  role        text not null check (role in ('composer', 'lyricist', 'topliner', 'arranger', 'producer', 'other')),
  share_pct   numeric(5,2) not null check (share_pct > 0 and share_pct <= 100),
  pro         text check (pro is null or char_length(pro) <= 40),
  ipi         text check (ipi is null or ipi ~ '^[0-9]{9,11}$'),
  unique (sheet_id, user_id)
);
alter table public.writer_split_shares enable row level security;

create table if not exists public.writer_split_signatures (
  sheet_id    uuid not null references public.writer_split_sheets (id) on delete cascade,
  user_id     uuid not null references auth.users (id) on delete cascade,
  typed_name  text not null check (char_length(typed_name) between 2 and 120),
  sheet_hash  text not null,              -- SHA-256 of exactly what they signed
  signed_at   timestamptz not null default now(),
  primary key (sheet_id, user_id)
);
alter table public.writer_split_signatures enable row level security;

-- Private storage for demos and stems (played through short-lived signed links).
insert into storage.buckets (id, name, public, file_size_limit)
values ('writer-demos', 'writer-demos', false, 52428800)
on conflict (id) do nothing;
