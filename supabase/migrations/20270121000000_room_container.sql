-- The room is the container: split history notes, invites with a proposed split,
-- self-service split import, and merch linked to a song (profit shared by the split if the seller chooses).
-- Safe to run more than once. Only adds tables and columns; never drops or deletes data.
-- New tables are server-only: RLS on and no policies (GRID's server checks room membership).

-- 1) Split history: why a version was made ("Amara joined at 30%", "Imported from a spreadsheet").
alter table public.writer_split_sheets add column if not exists change_note text check (change_note is null or char_length(change_note) <= 300);
alter table public.writer_split_sheets add column if not exists proposal_id uuid;

-- 2) Proposed splits sent with an invite or an import. Applied as a new split sheet version
--    once every invited writer has accepted (their acceptance is their signature).
create table if not exists public.writer_split_proposals (
  id            uuid primary key default gen_random_uuid(),
  song_id       uuid not null references public.writer_songs (id) on delete cascade,
  created_by    uuid references auth.users (id) on delete set null,
  kind          text not null check (kind in ('invite', 'import')),
  shares        jsonb not null,                 -- [{ userId, role, pct }]
  base_version  integer not null default 0,     -- the split sheet version it was based on (0 = none)
  status        text not null default 'open' check (status in ('open', 'applied', 'stale', 'cancelled')),
  applied_version integer,
  created_at    timestamptz not null default now(),
  applied_at    timestamptz
);
create index if not exists writer_split_proposals_song_idx on public.writer_split_proposals (song_id, status);
alter table public.writer_split_proposals enable row level security;

alter table public.writer_song_members add column if not exists proposal_id uuid references public.writer_split_proposals (id) on delete set null;
alter table public.writer_song_members add column if not exists accepted_name text check (accepted_name is null or char_length(accepted_name) between 2 and 120);
alter table public.writer_song_members add column if not exists accepted_at timestamptz;
alter table public.writer_song_members add column if not exists counter_pct numeric(5,2) check (counter_pct is null or (counter_pct > 0 and counter_pct < 100));
alter table public.writer_song_members add column if not exists counter_note text check (counter_note is null or char_length(counter_note) <= 300);
alter table public.writer_song_members add column if not exists counter_name text check (counter_name is null or char_length(counter_name) between 2 and 120);
alter table public.writer_song_members add column if not exists counter_at timestamptz;

-- 3) Merch linked to a song (marketplace merch listings).
create table if not exists public.writer_merch_links (
  song_id     uuid not null references public.writer_songs (id) on delete cascade,
  listing_id  uuid not null references public.marketplace_listings (id) on delete cascade,
  linked_by   uuid references auth.users (id) on delete set null,
  created_at  timestamptz not null default now(),
  primary key (song_id, listing_id)
);
create index if not exists writer_merch_links_listing_idx on public.writer_merch_links (listing_id);
alter table public.writer_merch_links enable row level security;

-- 4) When the seller chose to share a linked item's profit by the signed split.
--    Sales paid inside a period are split; turning sharing off only affects later sales.
create table if not exists public.writer_merch_shares (
  id          uuid primary key default gen_random_uuid(),
  song_id     uuid not null references public.writer_songs (id) on delete cascade,
  listing_id  uuid not null references public.marketplace_listings (id) on delete cascade,
  created_by  uuid references auth.users (id) on delete set null,
  starts_at   timestamptz not null default now(),
  ends_at     timestamptz
);
create unique index if not exists writer_merch_shares_open_idx on public.writer_merch_shares (listing_id) where ends_at is null;
create index if not exists writer_merch_shares_song_idx on public.writer_merch_shares (song_id);
alter table public.writer_merch_shares enable row level security;

-- Quick check: three rows, rls = true
select relname as table_name, relrowsecurity as rls from pg_class
where relnamespace = 'public'::regnamespace and relname in ('writer_split_proposals', 'writer_merch_links', 'writer_merch_shares');
