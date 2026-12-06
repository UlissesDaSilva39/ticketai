-- GRID Remix (R1): producers open tracks for remixes and sell the stems; remixers
-- submit remixes; the original artist approves official remixes, which go on GRID
-- Licensing with an automatic artist / remixer split.
-- New tables only, plus 'remix' added to two existing post checks (the old values
-- are all kept). Nothing is dropped or deleted. Safe to run more than once.
-- Access: server-only (RLS on, no policies), like the Writers Room.

create table if not exists public.remix_tracks (
  id                 uuid primary key default gen_random_uuid(),
  owner_id           uuid not null references auth.users (id) on delete cascade,
  title              text not null check (char_length(title) between 1 and 120),
  artist_name        text not null check (char_length(artist_name) between 1 and 120),
  genre              text check (genre is null or char_length(genre) <= 40),
  bpm                integer check (bpm is null or bpm between 30 and 300),
  song_key           text check (song_key is null or char_length(song_key) <= 12),
  description        text check (description is null or char_length(description) <= 1000),
  cover_url          text check (cover_url is null or (char_length(cover_url) <= 500 and cover_url ~ '^https://')),
  preview_path       text check (preview_path is null or char_length(preview_path) <= 300),  -- private remix-files bucket
  stems_price_pence  integer not null default 0 check (stems_price_pence = 0 or stems_price_pence between 100 and 50000),
  artist_pct         integer not null default 50 check (artist_pct between 10 and 90),
  status             text not null default 'draft' check (status in ('draft', 'open', 'closed')),
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
create index if not exists remix_tracks_open_idx on public.remix_tracks (status, created_at desc);
create index if not exists remix_tracks_owner_idx on public.remix_tracks (owner_id, created_at desc);
alter table public.remix_tracks enable row level security;

create table if not exists public.remix_stems (
  id          uuid primary key default gen_random_uuid(),
  track_id    uuid not null references public.remix_tracks (id) on delete cascade,
  name        text not null check (char_length(name) between 1 and 80),
  file_path   text not null check (char_length(file_path) <= 300),
  created_at  timestamptz not null default now()
);
create index if not exists remix_stems_track_idx on public.remix_stems (track_id, created_at);
alter table public.remix_stems enable row level security;

-- One row per stems purchase, with the frozen Remix Licence the remixer accepted.
create table if not exists public.remix_purchases (
  id                 uuid primary key default gen_random_uuid(),
  track_id           uuid not null references public.remix_tracks (id) on delete restrict,
  buyer_id           uuid not null references auth.users (id) on delete restrict,
  seller_id          uuid not null references auth.users (id) on delete restrict,
  amount_pence       integer not null check (amount_pence >= 0),   -- what the artist earns
  fee_pence          integer not null check (fee_pence >= 0),      -- GRID fee
  total_pence        integer not null check (total_pence >= 0),    -- what the remixer paid
  status             text not null default 'pending' check (status in ('pending', 'paid', 'cancelled', 'refunded')),
  terms_version      text not null,
  terms_text         text not null check (char_length(terms_text) <= 20000),
  terms_sha256       text not null,
  buyer_legal_name   text not null check (char_length(buyer_legal_name) between 2 and 200),
  stripe_session_id  text,
  stripe_payment_intent text,
  created_at         timestamptz not null default now(),
  paid_at            timestamptz
);
create index if not exists remix_purchases_track_idx on public.remix_purchases (track_id, status);
create index if not exists remix_purchases_buyer_idx on public.remix_purchases (buyer_id, status);
create index if not exists remix_purchases_seller_idx on public.remix_purchases (seller_id, status);
alter table public.remix_purchases enable row level security;

create table if not exists public.remix_submissions (
  id           uuid primary key default gen_random_uuid(),
  track_id     uuid not null references public.remix_tracks (id) on delete cascade,
  remixer_id   uuid not null references auth.users (id) on delete cascade,
  title        text not null check (char_length(title) between 1 and 160),
  genre        text check (genre is null or char_length(genre) <= 40),
  bpm          integer check (bpm is null or bpm between 30 and 300),
  file_path    text not null check (char_length(file_path) <= 300),
  status       text not null default 'pending' check (status in ('pending', 'approved', 'declined')),
  listing_id   uuid references public.licence_listings (id) on delete set null,
  created_at   timestamptz not null default now(),
  decided_at   timestamptz
);
create index if not exists remix_submissions_track_idx on public.remix_submissions (track_id, status, created_at desc);
create index if not exists remix_submissions_remixer_idx on public.remix_submissions (remixer_id, created_at desc);
alter table public.remix_submissions enable row level security;

-- An official remix on GRID Licensing and how each licence sale is split.
create table if not exists public.remix_listings (
  listing_id     uuid primary key references public.licence_listings (id) on delete cascade,
  submission_id  uuid not null unique references public.remix_submissions (id) on delete cascade,
  track_id       uuid not null references public.remix_tracks (id) on delete cascade,
  artist_id      uuid not null references auth.users (id) on delete cascade,
  remixer_id     uuid not null references auth.users (id) on delete cascade,
  artist_pct     integer not null check (artist_pct between 10 and 90),
  created_at     timestamptz not null default now()
);
create index if not exists remix_listings_remixer_idx on public.remix_listings (remixer_id);
create index if not exists remix_listings_track_idx on public.remix_listings (track_id);
alter table public.remix_listings enable row level security;

-- "Open for remixes" posts in the feed (keeps every existing value).
do $$
begin
  alter table public.posts drop constraint if exists posts_type_check;
  alter table public.posts add constraint posts_type_check
    check (post_type in ('update', 'release', 'gig', 'looking_for', 'poll', 'sell', 'wanted', 'remix'));
  alter table public.posts drop constraint if exists posts_item_check;
  alter table public.posts add constraint posts_item_check check (
    (item_kind is null and item_id is null)
    or (item_kind in ('listing', 'gear', 'service', 'licence', 'event', 'remix') and item_id is not null));
end $$;

-- Private storage for previews, stems and submitted remixes (signed links only).
insert into storage.buckets (id, name, public, file_size_limit)
values ('remix-files', 'remix-files', false, 209715200)
on conflict (id) do nothing;
