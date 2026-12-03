-- JUKE recommendations: what each member tells JUKE (genres and moods they
-- like, things to hide, "not for me", "more like this").
-- Safe to run more than once. Creates only; never drops or deletes data.
-- Server-only tables (RLS on, no policies): the app reads and writes for the member.

create table if not exists public.juke_prefs (
  user_id uuid primary key references auth.users(id) on delete cascade,
  genres text[] not null default '{}' check (cardinality(genres) <= 12),
  moods text[] not null default '{}' check (cardinality(moods) <= 6),
  updated_at timestamptz not null default now()
);
alter table public.juke_prefs enable row level security;

create table if not exists public.juke_feedback (
  user_id uuid not null references auth.users(id) on delete cascade,
  item_type text not null check (item_type in ('event', 'person', 'listing')),
  item_id text not null check (char_length(item_id) between 1 and 80),
  action text not null check (action in ('hide', 'not_for_me', 'more_like_this')),
  genres text[] not null default '{}',        -- the item's genres, so "not for me" can lower similar items
  source_id text,                             -- organiser / seller, for the same reason
  created_at timestamptz not null default now(),
  primary key (user_id, item_type, item_id)
);
create index if not exists juke_feedback_user_idx on public.juke_feedback (user_id, created_at desc);
alter table public.juke_feedback enable row level security;
