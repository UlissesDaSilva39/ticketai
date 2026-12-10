-- Create content: music-first posts made from GRID activity, shared by the creator themselves.
-- GRID never connects to or posts on other platforms. Safe to run more than once; never drops or deletes data.
-- All tables are server-only: RLS on, no policies.

-- 1) Drafts and what was shared (so people can come back to them).
create table if not exists public.share_drafts (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users (id) on delete cascade,
  template     text not null check (template in ('finished', 'stems', 'drop', 'out_now', 'milestone', 'collab')),
  source_kind  text not null check (source_kind in ('song', 'part', 'listing', 'milestone', 'profile')),
  source_id    text not null check (char_length(source_id) <= 80),
  clip_start   numeric(7,2) not null default 0 check (clip_start >= 0),
  clip_len     smallint not null default 20 check (clip_len between 5 and 30),
  captions     jsonb not null default '{}'::jsonb,
  shared_to    text[] not null default '{}',
  post_id      uuid,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index if not exists share_drafts_user_idx on public.share_drafts (user_id, updated_at desc);
alter table public.share_drafts enable row level security;

-- 2) Unreleased music belongs to everyone on the split: each writer allows (or not) short teasers.
create table if not exists public.writer_teaser_consents (
  song_id     uuid not null references public.writer_songs (id) on delete cascade,
  user_id     uuid not null references auth.users (id) on delete cascade,
  allowed_at  timestamptz not null default now(),
  primary key (song_id, user_id)
);
alter table public.writer_teaser_consents enable row level security;

-- 3) Social handles and whether collaborators may tag you (off unless you turn it on).
create table if not exists public.creator_socials (
  user_id        uuid primary key references auth.users (id) on delete cascade,
  instagram      text check (instagram is null or instagram ~ '^[A-Za-z0-9._]{1,30}$'),
  tiktok         text check (tiktok is null or tiktok ~ '^[A-Za-z0-9._]{1,24}$'),
  x              text check (x is null or x ~ '^[A-Za-z0-9_]{1,15}$'),
  allow_tagging  boolean not null default false,
  updated_at     timestamptz not null default now()
);
alter table public.creator_socials enable row level security;

-- 4) Milestones already celebrated (each shown once).
create table if not exists public.milestones_seen (
  user_id  uuid not null references auth.users (id) on delete cascade,
  key      text not null check (char_length(key) <= 60),
  seen_at  timestamptz not null default now(),
  primary key (user_id, key)
);
alter table public.milestones_seen enable row level security;
