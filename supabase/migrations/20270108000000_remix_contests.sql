-- GRID Remix (R2): remix contests. A Pro/Premium artist runs a contest on a track
-- open for remixes; entering = buying the stems; an optional cash prize is paid
-- upfront and held by GRID until the winners are announced; fans vote.
-- New tables plus one new nullable column (remix_submissions.contest_id).
-- Nothing is dropped or deleted. Safe to run more than once. Needs the R1 SQL first.
-- Access: server-only (RLS on, no policies).

create table if not exists public.remix_contests (
  id                    uuid primary key default gen_random_uuid(),
  track_id              uuid not null references public.remix_tracks (id) on delete restrict,
  host_id               uuid not null references auth.users (id) on delete restrict,
  title                 text not null check (char_length(title) between 3 and 140),
  brief                 text not null check (char_length(brief) between 10 and 2000),
  prize_pence           integer not null default 0 check (prize_pence = 0 or prize_pence between 1000 and 500000),
  fee_pence             integer not null default 0 check (fee_pence >= 0),
  runners_up            integer not null default 2 check (runners_up between 0 and 5),
  fan_vote              boolean not null default true,
  featured              boolean not null default false,
  closes_at             timestamptz not null,
  status                text not null default 'pending_payment' check (status in ('pending_payment', 'live', 'announced', 'cancelled')),
  stripe_session_id     text,
  stripe_payment_intent text,
  paid_at               timestamptz,
  refunded_at           timestamptz,
  announced_at          timestamptz,
  created_at            timestamptz not null default now()
);
create index if not exists remix_contests_status_idx on public.remix_contests (status, closes_at);
create index if not exists remix_contests_track_idx on public.remix_contests (track_id, status);
create index if not exists remix_contests_host_idx on public.remix_contests (host_id, created_at desc);
alter table public.remix_contests enable row level security;

-- A remix sent while a contest is live is that contest's entry.
alter table public.remix_submissions add column if not exists contest_id uuid references public.remix_contests (id) on delete set null;
create index if not exists remix_submissions_contest_idx on public.remix_submissions (contest_id, status);

create table if not exists public.remix_contest_votes (
  contest_id     uuid not null references public.remix_contests (id) on delete cascade,
  submission_id  uuid not null references public.remix_submissions (id) on delete cascade,
  voter_id       uuid not null references auth.users (id) on delete cascade,
  created_at     timestamptz not null default now(),
  primary key (submission_id, voter_id)
);
create index if not exists remix_contest_votes_contest_idx on public.remix_contest_votes (contest_id);
alter table public.remix_contest_votes enable row level security;

create table if not exists public.remix_contest_results (
  contest_id     uuid not null references public.remix_contests (id) on delete cascade,
  submission_id  uuid not null references public.remix_submissions (id) on delete cascade,
  remixer_id     uuid not null references auth.users (id) on delete cascade,
  place          text not null check (place in ('winner', 'runner_up', 'fan_favourite')),
  prize_pence    integer not null default 0 check (prize_pence >= 0),
  votes          integer not null default 0,
  created_at     timestamptz not null default now(),
  primary key (contest_id, submission_id, place)
);
create index if not exists remix_contest_results_remixer_idx on public.remix_contest_results (remixer_id);
alter table public.remix_contest_results enable row level security;
