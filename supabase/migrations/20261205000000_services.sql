-- GRID Services: session musicians, sound engineers and DJs.
-- Listings with packages, escrow orders (remote jobs and on-site bookings),
-- custom quotes, availability, order timeline, reviews and disputes.
-- All writes go through the server (service key); RLS only allows reading
-- what each person may see. Safe to run more than once.
begin;

-- 1) Listings
create table if not exists public.service_listings (
  id               uuid primary key default gen_random_uuid(),
  seller_id        uuid not null references auth.users (id) on delete cascade,
  category         text not null check (category in ('musician', 'engineer', 'dj')),
  specialty        text not null check (char_length(specialty) between 2 and 40),
  title            text not null check (char_length(title) between 8 and 90),
  description      text not null check (char_length(description) between 30 and 4000),
  genres           text[] not null default '{}',
  mode             text not null check (mode in ('remote', 'onsite', 'both')),
  city             text check (char_length(city) <= 80),
  travel_km        integer check (travel_km between 0 and 2000),
  equipment        text check (char_length(equipment) <= 1000),
  cover_url        text check (cover_url is null or cover_url ~ '^https://'),
  portfolio        jsonb not null default '[]',
  faq              jsonb not null default '[]',
  packages         jsonb not null,
  addons           jsonb not null default '[]',
  cancellation     text not null default 'moderate' check (cancellation in ('flexible', 'moderate', 'strict')),
  status           text not null default 'active' check (status in ('active', 'paused', 'deleted')),
  views            integer not null default 0,
  rating_avg       numeric(3,2) not null default 0,
  rating_count     integer not null default 0,
  orders_completed integer not null default 0,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create index if not exists service_listings_browse_idx on public.service_listings (status, category, created_at desc);
create index if not exists service_listings_seller_idx on public.service_listings (seller_id);
alter table public.service_listings enable row level security;
drop policy if exists "service listings read" on public.service_listings;
create policy "service listings read" on public.service_listings for select using (status = 'active' or auth.uid() = seller_id);

-- 2) Availability (dates a seller is blocked or booked)
create table if not exists public.service_availability (
  seller_id  uuid not null references auth.users (id) on delete cascade,
  day        date not null,
  status     text not null check (status in ('blocked', 'booked')),
  order_id   uuid,
  primary key (seller_id, day)
);
alter table public.service_availability enable row level security;
drop policy if exists "service availability read" on public.service_availability;
create policy "service availability read" on public.service_availability for select using (true);

-- 3) Custom quotes (buyer asks, seller offers a price)
create table if not exists public.service_quotes (
  id             uuid primary key default gen_random_uuid(),
  listing_id     uuid not null references public.service_listings (id) on delete cascade,
  seller_id      uuid not null references auth.users (id) on delete cascade,
  buyer_id       uuid not null references auth.users (id) on delete cascade,
  brief          text not null check (char_length(brief) between 10 and 3000),
  event_date     date,
  hours          integer check (hours between 1 and 24),
  price_pence    integer check (price_pence between 500 and 1000000),
  delivery_days  integer check (delivery_days between 1 and 90),
  seller_note    text check (char_length(seller_note) <= 1000),
  status         text not null default 'requested' check (status in ('requested', 'offered', 'accepted', 'declined', 'expired')),
  offered_at     timestamptz,
  created_at     timestamptz not null default now(),
  check (seller_id <> buyer_id)
);
create index if not exists service_quotes_seller_idx on public.service_quotes (seller_id, status, created_at desc);
create index if not exists service_quotes_buyer_idx on public.service_quotes (buyer_id, created_at desc);
alter table public.service_quotes enable row level security;
drop policy if exists "service quotes parties" on public.service_quotes;
create policy "service quotes parties" on public.service_quotes for select using (auth.uid() in (seller_id, buyer_id));

-- 4) Orders (money is held by GRID until the buyer approves or it auto-releases)
create table if not exists public.service_orders (
  id                 uuid primary key default gen_random_uuid(),
  listing_id         uuid references public.service_listings (id) on delete set null,
  quote_id           uuid references public.service_quotes (id) on delete set null,
  seller_id          uuid not null references auth.users (id) on delete cascade,
  buyer_id           uuid not null references auth.users (id) on delete cascade,
  kind               text not null check (kind in ('remote', 'onsite')),
  title              text not null,
  package_tier       text,
  brief              text check (char_length(brief) <= 3000),
  addons             jsonb not null default '[]',
  price_pence        integer not null check (price_pence > 0),
  buyer_fee_pence    integer not null default 0,
  seller_fee_pence   integer not null default 0,
  total_pence        integer not null,
  deposit_pence      integer not null default 0,
  balance_pence      integer not null default 0,
  paid_pence         integer not null default 0,
  refunded_pence     integer not null default 0,
  seller_earn_pence  integer not null default 0,
  delivery_days      integer,
  revisions_allowed  integer not null default 0,
  revisions_used     integer not null default 0,
  event_date         date,
  event_time         text,
  venue              text,
  hours              integer,
  cancellation       text,
  status             text not null default 'pending_payment' check (status in (
                       'pending_payment', 'in_progress', 'delivered', 'revision', 'booked',
                       'awaiting_balance', 'performed', 'completed', 'cancelled', 'disputed', 'refunded')),
  due_at             timestamptz,
  delivered_at       timestamptz,
  auto_release_at    timestamptz,
  completed_at       timestamptz,
  released           boolean not null default false,
  dispute_reason     text,
  resolution         text,
  deposit_session_id text,
  balance_session_id text,
  payment_intents    text[] not null default '{}',
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  check (seller_id <> buyer_id)
);
create index if not exists service_orders_seller_idx on public.service_orders (seller_id, status, created_at desc);
create index if not exists service_orders_buyer_idx on public.service_orders (buyer_id, created_at desc);
create index if not exists service_orders_release_idx on public.service_orders (status, auto_release_at);
alter table public.service_orders enable row level security;
drop policy if exists "service orders parties" on public.service_orders;
create policy "service orders parties" on public.service_orders for select using (auth.uid() in (seller_id, buyer_id));

-- 5) Order timeline: messages, deliveries, revisions, payments, decisions
create table if not exists public.service_order_events (
  id          uuid primary key default gen_random_uuid(),
  order_id    uuid not null references public.service_orders (id) on delete cascade,
  actor_id    uuid references auth.users (id) on delete set null,
  kind        text not null check (kind in ('created', 'paid', 'message', 'delivery', 'revision', 'approved', 'auto_released',
                'performed', 'dispute', 'resolved', 'cancelled', 'refund', 'declined', 'reminder')),
  body        text check (char_length(body) <= 4000),
  files       jsonb not null default '[]',
  created_at  timestamptz not null default now()
);
create index if not exists service_order_events_order_idx on public.service_order_events (order_id, created_at);
alter table public.service_order_events enable row level security;
drop policy if exists "service order events parties" on public.service_order_events;
create policy "service order events parties" on public.service_order_events for select
  using (exists (select 1 from public.service_orders o where o.id = order_id and auth.uid() in (o.seller_id, o.buyer_id)));

-- 6) Reviews (one per completed order, by the buyer)
create table if not exists public.service_reviews (
  id          uuid primary key default gen_random_uuid(),
  order_id    uuid not null unique references public.service_orders (id) on delete cascade,
  listing_id  uuid references public.service_listings (id) on delete set null,
  seller_id   uuid not null references auth.users (id) on delete cascade,
  buyer_id    uuid not null references auth.users (id) on delete cascade,
  rating      integer not null check (rating between 1 and 5),
  body        text check (char_length(body) <= 2000),
  reply       text check (char_length(reply) <= 1000),
  created_at  timestamptz not null default now()
);
create index if not exists service_reviews_listing_idx on public.service_reviews (listing_id, created_at desc);
alter table public.service_reviews enable row level security;
drop policy if exists "service reviews read" on public.service_reviews;
create policy "service reviews read" on public.service_reviews for select using (true);

-- 7) Private files (briefs and deliveries): only reachable through signed links from the server.
insert into storage.buckets (id, name, public, file_size_limit)
values ('service-files', 'service-files', false, 52428800)
on conflict (id) do nothing;

-- 8) Service listings can be boosted too.
do $$
begin
  if to_regclass('public.boosts') is not null then
    alter table public.boosts drop constraint if exists boosts_kind_check;
    alter table public.boosts add constraint boosts_kind_check check (kind in ('post', 'listing', 'live', 'profile', 'service'));
  end if;
end $$;

-- 9) Count a listing view in one statement. Server only.
create or replace function public.grid_service_view(p_id uuid)
returns void language sql security definer set search_path = public as $$
  update public.service_listings set views = views + 1 where id = p_id and status = 'active';
$$;
revoke all on function public.grid_service_view(uuid) from public, anon, authenticated;
grant execute on function public.grid_service_view(uuid) to service_role;

commit;

-- Quick check: six rows, rls = true
select relname as table_name, relrowsecurity as rls
from pg_class
where relnamespace = 'public'::regnamespace
  and relname in ('service_listings', 'service_availability', 'service_quotes', 'service_orders', 'service_order_events', 'service_reviews');
