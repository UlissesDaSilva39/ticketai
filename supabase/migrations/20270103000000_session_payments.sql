-- ============================================================
-- GRID Sessions part 2: paid tickets, priority questions,
-- A&R feedback slots and replays.
--
-- Money: Stripe Checkout. The host's share goes into their GRID seller
-- balance once it is earned (ticket: session ended; priority question:
-- answered; slot: played). Anything not earned is refunded.
--   Tickets/replays: host 90% · Priority questions: host 70% · Slots: host 85%
--
-- Only ADDS things. Nothing is dropped or deleted. Safe to run more than once.
-- Run 20270102000000_grid_sessions.sql first.
-- ============================================================
begin;

do $$ begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'live_streams' and column_name = 'format') then
    raise exception 'Run 20270102000000_grid_sessions.sql first (GRID Sessions part 1).';
  end if;
end $$;

-- 1. Prices on the session (null = that extra is off)
alter table public.live_streams add column if not exists ticket_pence   integer;
alter table public.live_streams add column if not exists backstage_free boolean not null default false;
alter table public.live_streams add column if not exists priority_pence integer;
alter table public.live_streams add column if not exists slot_pence     integer;
alter table public.live_streams add column if not exists slot_count     integer;
alter table public.live_streams add column if not exists replay_days    integer;
alter table public.live_streams add column if not exists settled_at     timestamptz;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'live_streams_prices_check') then
    alter table public.live_streams add constraint live_streams_prices_check check (
      (ticket_pence is null or ticket_pence between 100 and 50000) and
      (priority_pence is null or priority_pence between 100 and 5000) and
      (slot_pence is null or slot_pence between 100 and 10000) and
      (slot_count is null or slot_count between 1 and 50) and
      ((slot_pence is null) = (slot_count is null)) and
      (replay_days is null or replay_days between 1 and 90));
  end if;
end $$;

-- 2. The stream and replay links of PAID sessions. Private: only GRID's server reads
--    them and shows them to people with a ticket (no policies = no public access).
create table if not exists public.live_stream_private (
  stream_id     uuid primary key references public.live_streams (id) on delete cascade,
  provider      text not null check (provider in ('youtube', 'twitch')),
  provider_ref  text not null check (char_length(provider_ref) between 2 and 64),
  replay_url    text check (replay_url is null or (replay_url like 'https://%' and char_length(replay_url) <= 500)),
  updated_at    timestamptz not null default now()
);
alter table public.live_stream_private enable row level security;

-- 3. Every paid extra: tickets, priority questions, feedback slots
create table if not exists public.session_purchases (
  id                 uuid primary key default gen_random_uuid(),
  stream_id          uuid not null references public.live_streams (id) on delete restrict,
  buyer_id           uuid not null references auth.users (id) on delete restrict,
  host_id            uuid not null references auth.users (id) on delete restrict,
  kind               text not null check (kind in ('ticket', 'priority', 'slot')),
  amount_pence       integer not null check (amount_pence > 0),
  host_earn_pence    integer not null check (host_earn_pence >= 0),
  status             text not null default 'pending_payment' check (status in ('pending_payment', 'paid', 'earned', 'refunding', 'refunded', 'cancelled')),
  question_body      text check (question_body is null or char_length(question_body) between 3 and 280),
  question_id        uuid references public.live_questions (id) on delete set null,
  track_title        text check (track_title is null or char_length(track_title) between 1 and 120),
  track_url          text check (track_url is null or (track_url like 'https://%' and char_length(track_url) <= 500)),
  slot_state         text check (slot_state is null or slot_state in ('queued', 'playing', 'played', 'skipped')),
  stripe_session_id  text unique,
  created_at         timestamptz not null default now(),
  paid_at            timestamptz,
  settled_at         timestamptz,
  check (buyer_id <> host_id)
);
create index if not exists session_purchases_stream_idx on public.session_purchases (stream_id, kind, status);
create index if not exists session_purchases_buyer_idx on public.session_purchases (buyer_id, created_at desc);
create index if not exists session_purchases_host_idx on public.session_purchases (host_id, status);
-- One ticket per person per session (unpaid attempts don't count).
create unique index if not exists session_purchases_one_ticket on public.session_purchases (stream_id, buyer_id)
  where kind = 'ticket' and status in ('paid', 'earned');

alter table public.session_purchases enable row level security;
drop policy if exists "session purchases own" on public.session_purchases;
create policy "session purchases own" on public.session_purchases for select to authenticated
  using (buyer_id = auth.uid() or host_id = auth.uid());

-- 4. Priority questions in the Q&A
alter table public.live_questions add column if not exists priority boolean not null default false;

commit;

-- Check: should list 2 tables with rls = true
select relname as table_name, relrowsecurity as rls
from pg_class where relnamespace = 'public'::regnamespace
  and relname in ('live_stream_private', 'session_purchases')
order by 1;
