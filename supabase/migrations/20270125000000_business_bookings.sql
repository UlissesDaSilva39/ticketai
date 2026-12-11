-- GRID Business: booking offers to artists (accepted offers become a GRID
-- held-payment booking in service_orders) and a log of talent searches for
-- Talent insights ("genres businesses searched here").
-- Safe to run more than once. Creates only; never drops or deletes data.
-- Server-only tables (RLS on, no policies): the app checks who can see what.

create table if not exists public.booking_offers (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references auth.users(id) on delete cascade,
  artist_id uuid not null references auth.users(id) on delete cascade,
  org_id uuid references public.orgs(id) on delete set null,
  event_date date not null,
  set_start text check (set_start is null or set_start ~ '^[0-2][0-9]:[0-5][0-9]$'),
  set_end text check (set_end is null or set_end ~ '^[0-2][0-9]:[0-5][0-9]$'),
  venue text not null check (char_length(venue) between 2 and 140),
  capacity integer check (capacity is null or capacity between 1 and 100000),
  fee_pence integer not null check (fee_pence between 500 and 1000000),
  message text check (message is null or char_length(message) <= 1500),
  status text not null default 'sent' check (status in ('awaiting_approval', 'sent', 'countered', 'accepted', 'declined', 'withdrawn', 'expired', 'not_approved')),
  agreed boolean not null default false,
  counter_fee_pence integer check (counter_fee_pence is null or counter_fee_pence between 500 and 1000000),
  counter_note text check (counter_note is null or char_length(counter_note) <= 500),
  decline_note text check (decline_note is null or char_length(decline_note) <= 500),
  spend_request_id uuid references public.org_spend_requests(id) on delete set null,
  order_id uuid references public.service_orders(id) on delete set null,
  conversation_id uuid,
  expires_at timestamptz,
  responded_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (sender_id <> artist_id)
);
create index if not exists booking_offers_artist_idx on public.booking_offers (artist_id, status, created_at desc);
create index if not exists booking_offers_sender_idx on public.booking_offers (sender_id, created_at desc);
create index if not exists booking_offers_org_idx on public.booking_offers (org_id, created_at desc);
create index if not exists booking_offers_date_idx on public.booking_offers (artist_id, event_date);
create index if not exists booking_offers_request_idx on public.booking_offers (spend_request_id);
alter table public.booking_offers enable row level security;

create table if not exists public.talent_searches (
  id bigint generated always as identity primary key,
  user_id uuid references auth.users(id) on delete set null,
  org_id uuid references public.orgs(id) on delete set null,
  query text not null check (char_length(query) <= 300),
  genres text[] not null default '{}',
  city text check (city is null or char_length(city) <= 80),
  event_date date,
  budget_pence integer,
  results integer not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists talent_searches_city_idx on public.talent_searches (city, created_at desc);
alter table public.talent_searches enable row level security;
