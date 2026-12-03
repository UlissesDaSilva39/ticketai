-- GRID Marketplace: Gear (instruments, DJ, studio, live sound, lighting…).
-- Adds gear details to marketplace listings, a photos table, and delivery /
-- collection steps on orders (payment held until the buyer has the gear).
-- Safe to run more than once. It never deletes data: the only things it
-- replaces are two CHECK rules on marketplace_listings, widened so that
-- "gear" is an allowed type and gear can cost up to £50,000.

-- 1. Allow the new type and higher prices.
alter table public.marketplace_listings drop constraint if exists marketplace_listings_kind_check;
alter table public.marketplace_listings add constraint marketplace_listings_kind_check
  check (kind in ('beat', 'sample_pack', 'service', 'merch', 'gear'));
alter table public.marketplace_listings drop constraint if exists marketplace_listings_price_pence_check;
alter table public.marketplace_listings add constraint marketplace_listings_price_pence_check
  check (price_pence between 100 and 5000000);

-- 2. Gear details (empty for beats, packs, services and merch).
alter table public.marketplace_listings
  add column if not exists department text,
  add column if not exists category text,
  add column if not exists brand text check (brand is null or char_length(brand) <= 60),
  add column if not exists model text check (model is null or char_length(model) <= 80),
  add column if not exists year smallint check (year is null or year between 1900 and 2100),
  add column if not exists condition text check (condition is null or condition in ('brand_new', 'mint', 'excellent', 'very_good', 'good', 'fair', 'for_parts')),
  add column if not exists seller_type text check (seller_type is null or seller_type in ('private', 'business')),
  add column if not exists quantity integer not null default 1 check (quantity >= 0),
  add column if not exists accepts_offers boolean not null default false,
  add column if not exists min_offer_pence integer check (min_offer_pence is null or min_offer_pence >= 100),
  add column if not exists shipping_pence integer check (shipping_pence is null or shipping_pence between 0 and 50000),
  add column if not exists collection boolean not null default false,
  add column if not exists location text check (location is null or char_length(location) <= 80),
  add column if not exists postcode_area text check (postcode_area is null or postcode_area ~ '^[A-Z]{1,2}[0-9][0-9A-Z]?$'),
  add column if not exists lat double precision,
  add column if not exists lng double precision,
  add column if not exists returns_days smallint check (returns_days is null or returns_days between 0 and 90),
  add column if not exists includes text check (includes is null or char_length(includes) <= 300),
  add column if not exists original_price_pence integer;
create index if not exists marketplace_gear_browse_idx on public.marketplace_listings (kind, department, category, status, created_at desc);

-- 3. Photos (public image links from GRID's own storage), up to 10 per listing.
create table if not exists public.marketplace_listing_photos (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.marketplace_listings(id) on delete cascade,
  url text not null check (char_length(url) <= 600),
  position smallint not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists marketplace_listing_photos_idx on public.marketplace_listing_photos (listing_id, position);
alter table public.marketplace_listing_photos enable row level security;
drop policy if exists "marketplace photos readable" on public.marketplace_listing_photos;
create policy "marketplace photos readable" on public.marketplace_listing_photos for select using (true);

-- 4. Gear orders: delivery or collection, and the money is held until the buyer has it.
alter table public.marketplace_orders
  add column if not exists delivery_method text check (delivery_method is null or delivery_method in ('delivery', 'collection')),
  add column if not exists shipping_pence integer not null default 0,
  add column if not exists held boolean not null default false,          -- true for gear until released
  add column if not exists shipped_at timestamptz,
  add column if not exists carrier text check (carrier is null or char_length(carrier) <= 60),
  add column if not exists tracking text check (tracking is null or char_length(tracking) <= 120),
  add column if not exists received_at timestamptz,
  add column if not exists release_at timestamptz,                        -- automatic release time if nobody reports a problem
  add column if not exists released_at timestamptz,
  add column if not exists problem text check (problem is null or char_length(problem) <= 2000),
  add column if not exists problem_at timestamptz,
  add column if not exists refunded_at timestamptz;
create index if not exists marketplace_orders_held_idx on public.marketplace_orders (held, release_at) where held;
