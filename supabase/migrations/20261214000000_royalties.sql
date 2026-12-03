-- Royalties tracker: statements a member imports (DistroKid, TuneCore, CD Baby,
-- Amuse, PRS, PPL…) and their lines, all converted to pounds.
-- Safe to run more than once; creates only, never drops. Server-only (RLS on, no policies).

create table if not exists public.royalty_statements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  source text not null check (source in ('distrokid', 'tunecore', 'cdbaby', 'amuse', 'prs', 'ppl', 'other')),
  filename text,
  currencies text[] not null default '{}',
  fx jsonb not null default '{}'::jsonb,       -- rates to GBP the member confirmed
  period_start date,
  period_end date,
  line_count integer not null default 0,
  total_gbp numeric(14, 4) not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists royalty_statements_user_idx on public.royalty_statements (user_id, created_at desc);
alter table public.royalty_statements enable row level security;

create table if not exists public.royalty_lines (
  id bigint generated always as identity primary key,
  statement_id uuid not null references public.royalty_statements(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  source text not null,
  category text not null check (category in ('streaming', 'songwriting', 'performance', 'other')),
  period date not null,
  title text not null,
  isrc text,
  store text,
  country text,
  quantity bigint,
  amount numeric(18, 6) not null,
  currency text not null,
  amount_gbp numeric(18, 6) not null
);
create index if not exists royalty_lines_user_period_idx on public.royalty_lines (user_id, period);
create index if not exists royalty_lines_statement_idx on public.royalty_lines (statement_id);
alter table public.royalty_lines enable row level security;
