-- GRID Writers Room (W2): agreements from templates, publishing songs to GRID
-- Licensing, and automatic split payouts. New tables only; nothing existing is
-- changed. Safe to run more than once. Server-only access (RLS on, no policies).

create table if not exists public.writer_agreements (
  id          uuid primary key default gen_random_uuid(),
  song_id     uuid not null references public.writer_songs (id) on delete cascade,
  template    text not null check (template in ('cowrite', 'arranger')),
  version     integer not null default 1,
  status      text not null default 'draft' check (status in ('draft', 'pending', 'signed', 'superseded', 'void')),
  fields      jsonb not null default '{}',
  body_text   text check (body_text is null or char_length(body_text) <= 40000),   -- frozen when sent to sign
  body_hash   text,                                                                 -- SHA-256 of body_text
  created_by  uuid references auth.users (id) on delete set null,
  created_at  timestamptz not null default now(),
  sent_at     timestamptz,
  locked_at   timestamptz
);
create index if not exists writer_agreements_song_idx on public.writer_agreements (song_id, created_at desc);
alter table public.writer_agreements enable row level security;

create table if not exists public.writer_agreement_parties (
  agreement_id uuid not null references public.writer_agreements (id) on delete cascade,
  user_id      uuid not null references auth.users (id) on delete cascade,
  party_label  text not null check (char_length(party_label) between 1 and 60),
  primary key (agreement_id, user_id)
);
alter table public.writer_agreement_parties enable row level security;

create table if not exists public.writer_agreement_signatures (
  agreement_id uuid not null references public.writer_agreements (id) on delete cascade,
  user_id      uuid not null references auth.users (id) on delete cascade,
  typed_name   text not null check (char_length(typed_name) between 2 and 120),
  body_hash    text not null,
  signed_at    timestamptz not null default now(),
  primary key (agreement_id, user_id)
);
alter table public.writer_agreement_signatures enable row level security;

-- A song published to GRID Licensing (one listing per song; the Lead Writer manages it).
create table if not exists public.writer_song_listings (
  song_id     uuid primary key references public.writer_songs (id) on delete cascade,
  listing_id  uuid not null unique references public.licence_listings (id) on delete cascade,
  lead_id     uuid not null references auth.users (id) on delete cascade,
  created_at  timestamptz not null default now()
);
alter table public.writer_song_listings enable row level security;

-- Which signed split sheet pays out licence sales, from when. A sale is split by the
-- latest row with effective_from at or before the sale, so later changes never
-- rewrite past sales.
create table if not exists public.writer_listing_splits (
  id              uuid primary key default gen_random_uuid(),
  listing_id      uuid not null references public.licence_listings (id) on delete cascade,
  song_id         uuid not null references public.writer_songs (id) on delete cascade,
  sheet_id        uuid not null references public.writer_split_sheets (id) on delete restrict,
  agreement_id    uuid references public.writer_agreements (id) on delete set null,
  effective_from  timestamptz not null default now()
);
create index if not exists writer_listing_splits_listing_idx on public.writer_listing_splits (listing_id, effective_from desc);
create index if not exists writer_listing_splits_sheet_idx on public.writer_listing_splits (sheet_id);
alter table public.writer_listing_splits enable row level security;
