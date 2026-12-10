-- GRID Reviews: real reviews from real orders.
--  * reviews: one per order per side. Buyers rate sellers (public on profiles, EPKs and cards);
--    sellers rate buyers ("Buyer: 4.9 ★"). Only people on a completed order can write one.
--    GRID Services buyer reviews stay in service_reviews and are shown together with these.
--  * review_helpful: "Helpful" votes.
--  * review_asks: when a member was asked (and reminded) to review an order.
--  * content_reports: reviews can be reported (the allowed types gain 'review').
-- Only adds tables and widens one check; nothing is dropped or deleted. Safe to run more than once.

create table if not exists public.reviews (
  id             uuid primary key default gen_random_uuid(),
  order_kind     text not null check (order_kind in ('gear', 'digital', 'service', 'licence', 'stems', 'compose_use', 'compose_award')),
  order_id       uuid not null,
  direction      text not null check (direction in ('buyer_to_seller', 'seller_to_buyer')),
  reviewer_id    uuid not null references auth.users (id) on delete cascade,
  subject_id     uuid not null references auth.users (id) on delete cascade,
  item_title     text not null check (char_length(item_title) between 1 and 200),
  rating         smallint not null check (rating between 1 and 5),
  tags           text[] not null default '{}',
  body           text check (body is null or char_length(body) <= 2000),
  reply          text check (reply is null or char_length(reply) <= 1000),
  reply_at       timestamptz,
  status         text not null default 'visible' check (status in ('visible', 'removed')),
  helpful_count  integer not null default 0,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  unique (order_kind, order_id, direction),
  check (reviewer_id <> subject_id)
);
create index if not exists reviews_subject_idx on public.reviews (subject_id, direction, status, created_at desc);
create index if not exists reviews_reviewer_idx on public.reviews (reviewer_id, created_at desc);
alter table public.reviews enable row level security;

create table if not exists public.review_helpful (
  review_id  uuid not null references public.reviews (id) on delete cascade,
  user_id    uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (review_id, user_id)
);
alter table public.review_helpful enable row level security;

create table if not exists public.review_asks (
  order_kind   text not null,
  order_id     uuid not null,
  direction    text not null check (direction in ('buyer_to_seller', 'seller_to_buyer')),
  user_id      uuid not null references auth.users (id) on delete cascade,
  asked_at     timestamptz not null default now(),
  reminded_at  timestamptz,
  primary key (order_kind, order_id, direction)
);
alter table public.review_asks enable row level security;

-- Only GRID's server reads and writes these tables (no direct access from browsers).

-- Reviews can be reported to the GRID team.
alter table public.content_reports drop constraint if exists content_reports_target_type_check;
alter table public.content_reports add constraint content_reports_target_type_check
  check (target_type in ('post', 'comment', 'profile', 'listing', 'gear', 'event', 'message', 'review'));
