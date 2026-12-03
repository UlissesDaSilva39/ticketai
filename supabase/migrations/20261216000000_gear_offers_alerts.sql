-- GRID Marketplace Gear, part 2: offers, saved gear and "Alert me" searches.
-- Safe to run more than once; creates and adds only, never drops or deletes.
-- Server-only tables (RLS on, no policies); the app checks who can do what.

create table if not exists public.marketplace_offers (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.marketplace_listings(id) on delete cascade,
  buyer_id uuid not null references auth.users(id) on delete cascade,
  seller_id uuid not null references auth.users(id) on delete cascade,
  amount_pence integer not null check (amount_pence >= 100),
  counter_pence integer check (counter_pence is null or counter_pence >= 100),
  message text check (message is null or char_length(message) <= 500),
  status text not null default 'pending' check (status in ('pending', 'countered', 'accepted', 'declined', 'withdrawn', 'expired', 'paid')),
  agreed_pence integer,
  expires_at timestamptz not null,
  responded_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists marketplace_offers_listing_idx on public.marketplace_offers (listing_id, status);
create index if not exists marketplace_offers_buyer_idx on public.marketplace_offers (buyer_id, created_at desc);
create index if not exists marketplace_offers_seller_idx on public.marketplace_offers (seller_id, created_at desc);
alter table public.marketplace_offers enable row level security;

alter table public.marketplace_orders add column if not exists offer_id uuid references public.marketplace_offers(id) on delete set null;

create table if not exists public.marketplace_saves (
  user_id uuid not null references auth.users(id) on delete cascade,
  listing_id uuid not null references public.marketplace_listings(id) on delete cascade,
  saved_price_pence integer,
  created_at timestamptz not null default now(),
  primary key (user_id, listing_id)
);
create index if not exists marketplace_saves_listing_idx on public.marketplace_saves (listing_id);
alter table public.marketplace_saves enable row level security;

create table if not exists public.marketplace_saved_searches (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  query jsonb not null,
  label text not null check (char_length(label) <= 160),
  email boolean not null default true,
  active boolean not null default true,
  last_alert_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists marketplace_saved_searches_user_idx on public.marketplace_saved_searches (user_id);
create index if not exists marketplace_saved_searches_active_idx on public.marketplace_saved_searches (active) where active;
alter table public.marketplace_saved_searches enable row level security;
