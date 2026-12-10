-- GRID Compose Room part 2: the parts library and "Parts wanted".
--  * Composers offer a part from their track for others to use: a price per use, an optional
--    exclusive price, and a split share they join the new track's split sheet with.
--  * Producers pay once (Stripe), the part is copied into their track, and the composer joins it.
--  * "Parts wanted": a producer posts the part they need with a fee paid up front and held by GRID;
--    composers send takes; the picked composer is paid and joins the split sheet.
-- Only adds tables; nothing is dropped or deleted. Safe to run more than once.

-- 1) Parts offered in the library (one listing per part).
create table if not exists public.compose_library (
  id               uuid primary key default gen_random_uuid(),
  part_id          uuid not null unique references public.compose_parts (id) on delete cascade,
  song_id          uuid not null references public.writer_songs (id) on delete cascade,
  owner_id         uuid not null references auth.users (id) on delete cascade,
  title            text not null check (char_length(title) between 1 and 120),
  part             text not null,
  genre            text check (genre is null or char_length(genre) <= 60),
  bpm              smallint check (bpm is null or bpm between 30 and 300),
  song_key         text check (song_key is null or char_length(song_key) <= 20),
  price_pence      integer not null check (price_pence between 99 and 50000),
  exclusive_pence  integer check (exclusive_pence is null or exclusive_pence between 999 and 500000),
  split_pct        numeric(4,1) not null default 5 check (split_pct between 1 and 20),
  status           text not null default 'open' check (status in ('open', 'closed', 'sold_exclusive')),
  uses             integer not null default 0,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create index if not exists compose_library_open_idx on public.compose_library (status, part, created_at desc);
create index if not exists compose_library_owner_idx on public.compose_library (owner_id);
alter table public.compose_library enable row level security;

-- 2) Each paid use of a library part.
create table if not exists public.compose_part_uses (
  id                 uuid primary key default gen_random_uuid(),
  listing_id         uuid not null references public.compose_library (id) on delete restrict,
  buyer_id           uuid not null references auth.users (id) on delete cascade,
  composer_id        uuid not null references auth.users (id) on delete cascade,
  target_song_id     uuid not null references public.writer_songs (id) on delete cascade,
  kind               text not null check (kind in ('standard', 'exclusive')),
  amount_pence       integer not null check (amount_pence > 0),
  fee_pence          integer not null default 0,
  composer_earn_pence integer not null default 0,
  split_pct          numeric(4,1) not null,
  status             text not null default 'pending' check (status in ('pending', 'paid', 'cancelled')),
  new_part_id        uuid references public.compose_parts (id) on delete set null,
  stripe_session_id  text unique,
  stripe_payment_intent text,
  created_at         timestamptz not null default now(),
  paid_at            timestamptz
);
create index if not exists compose_part_uses_composer_idx on public.compose_part_uses (composer_id, status);
create index if not exists compose_part_uses_buyer_idx on public.compose_part_uses (buyer_id, status);
alter table public.compose_part_uses enable row level security;

-- 3) Shares promised on a track's split sheet (from a library use or a picked take).
--    New split sheets for that track must give the composer at least this much.
create table if not exists public.compose_split_promises (
  id          uuid primary key default gen_random_uuid(),
  song_id     uuid not null references public.writer_songs (id) on delete cascade,
  user_id     uuid not null references auth.users (id) on delete cascade,
  pct         numeric(4,1) not null check (pct between 1 and 20),
  source      text not null check (source in ('library', 'wanted')),
  source_id   uuid not null,
  created_at  timestamptz not null default now(),
  unique (source, source_id)
);
create index if not exists compose_split_promises_song_idx on public.compose_split_promises (song_id);
alter table public.compose_split_promises enable row level security;

-- 4) "Parts wanted" requests: the fee is paid up front and held by GRID.
create table if not exists public.compose_requests (
  id                 uuid primary key default gen_random_uuid(),
  requester_id       uuid not null references auth.users (id) on delete cascade,
  song_id            uuid not null references public.writer_songs (id) on delete cascade,
  part               text not null,
  title              text not null check (char_length(title) between 3 and 140),
  details            text check (details is null or char_length(details) <= 1500),
  fee_pence          integer not null check (fee_pence between 1000 and 500000),
  split_pct          numeric(4,1) not null default 5 check (split_pct between 1 and 20),
  status             text not null default 'pending' check (status in ('pending', 'open', 'awarded', 'cancelled')),
  fee_rate           numeric(4,3) not null default 0.2,
  composer_id        uuid references auth.users (id) on delete set null,
  composer_earn_pence integer,
  picked_take_id     uuid,
  stripe_session_id  text unique,
  stripe_payment_intent text,
  created_at         timestamptz not null default now(),
  paid_at            timestamptz,
  awarded_at         timestamptz,
  cancelled_at       timestamptz
);
create index if not exists compose_requests_open_idx on public.compose_requests (status, created_at desc);
create index if not exists compose_requests_requester_idx on public.compose_requests (requester_id);
create index if not exists compose_requests_composer_idx on public.compose_requests (composer_id, status);
alter table public.compose_requests enable row level security;

-- 5) Takes sent for a request (audio in the private writer-demos bucket).
create table if not exists public.compose_request_takes (
  id           uuid primary key default gen_random_uuid(),
  request_id   uuid not null references public.compose_requests (id) on delete cascade,
  composer_id  uuid not null references auth.users (id) on delete cascade,
  file_path    text not null check (char_length(file_path) <= 300),
  note         text check (note is null or char_length(note) <= 500),
  status       text not null default 'sent' check (status in ('sent', 'picked', 'passed')),
  created_at   timestamptz not null default now(),
  unique (request_id, composer_id)
);
alter table public.compose_request_takes enable row level security;

-- No policies: only GRID's server reads and writes these, after its own checks.

-- Quick check: five rows, rls = true
select relname as table_name, relrowsecurity as rls from pg_class
where relnamespace = 'public'::regnamespace
  and relname in ('compose_library', 'compose_part_uses', 'compose_split_promises', 'compose_requests', 'compose_request_takes');
