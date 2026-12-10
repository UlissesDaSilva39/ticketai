-- GRID Problem centre: one way to report a problem on any order, with a case number,
-- a live status, a 24-hour reply deadline for the seller and a GRID decision when needed.
--  * problem_cases: one case per order problem (gear, downloads/merch, services, licences, stems).
--  * problem_case_events: the timeline (messages, photos, offers, decisions).
--  * problem-evidence: a private storage bucket for photos (only the buyer, the seller and GRID see them).
-- Only adds tables and a bucket; nothing is dropped or deleted. Safe to run more than once.

create sequence if not exists public.problem_case_no_seq start 10001;

create table if not exists public.problem_cases (
  id             uuid primary key default gen_random_uuid(),
  case_no        bigint not null unique default nextval('public.problem_case_no_seq'),
  order_kind     text not null check (order_kind in ('gear', 'digital', 'service', 'licence', 'stems')),
  order_id       uuid not null,
  title          text not null check (char_length(title) between 1 and 200),
  amount_pence   integer not null default 0 check (amount_pence >= 0),
  buyer_id       uuid not null references auth.users (id) on delete cascade,
  seller_id      uuid not null references auth.users (id) on delete cascade,
  reason         text not null check (reason in ('not_received', 'not_as_described', 'damaged', 'not_working', 'other')),
  details        text not null check (char_length(details) between 10 and 3000),
  status         text not null default 'awaiting_seller' check (status in ('awaiting_seller', 'awaiting_buyer', 'under_review', 'resolved', 'closed')),
  seller_due_at  timestamptz not null,
  buyer_due_at   timestamptz,
  reminded_at    timestamptz,
  escalated_at   timestamptz,
  offer          jsonb,
  outcome        text check (outcome is null or outcome in ('refund_full', 'refund_partial', 'release', 'closed_by_buyer')),
  outcome_pence  integer check (outcome_pence is null or outcome_pence >= 0),
  outcome_note   text check (outcome_note is null or char_length(outcome_note) <= 3000),
  decided_by     uuid references auth.users (id) on delete set null,
  resolved_at    timestamptz,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
-- Only one open case per order at a time.
create unique index if not exists problem_cases_one_open on public.problem_cases (order_kind, order_id) where status in ('awaiting_seller', 'awaiting_buyer', 'under_review');
create index if not exists problem_cases_buyer_idx on public.problem_cases (buyer_id, created_at desc);
create index if not exists problem_cases_seller_idx on public.problem_cases (seller_id, created_at desc);
create index if not exists problem_cases_open_idx on public.problem_cases (status, seller_due_at);
alter table public.problem_cases enable row level security;

create table if not exists public.problem_case_events (
  id          uuid primary key default gen_random_uuid(),
  case_id     uuid not null references public.problem_cases (id) on delete cascade,
  actor_id    uuid references auth.users (id) on delete set null,
  role        text not null check (role in ('buyer', 'seller', 'grid', 'system')),
  kind        text not null check (kind in ('opened', 'message', 'offer', 'offer_accepted', 'offer_declined', 'refund', 'side', 'escalated', 'reminder', 'decision', 'closed')),
  body        text check (body is null or char_length(body) <= 3000),
  photos      text[] not null default '{}',
  created_at  timestamptz not null default now()
);
create index if not exists problem_case_events_case_idx on public.problem_case_events (case_id, created_at);
alter table public.problem_case_events enable row level security;

-- Only GRID's server reads and writes these tables (no direct access from browsers).

-- Private bucket for evidence photos (served only through short-lived signed links).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('problem-evidence', 'problem-evidence', false, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'application/pdf'])
on conflict (id) do nothing;
