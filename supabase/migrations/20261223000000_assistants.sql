-- AI assistants (Career, Booking, Marketing): every draft, and every action the
-- member approved afterwards (posted, messaged, saved to profile). The AI never
-- sends or spends anything itself; these rows are the record of what the
-- member chose to do.
-- Safe to run more than once. Creates only; never drops or deletes data.
-- Server-only tables (RLS on, no policies).

create table if not exists public.assistant_runs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  assistant text not null check (assistant in ('career', 'booking', 'marketing')),
  task text not null check (char_length(task) <= 40),
  input jsonb not null default '{}'::jsonb,
  output jsonb,
  created_at timestamptz not null default now()
);
create index if not exists assistant_runs_user_idx on public.assistant_runs (user_id, created_at desc);
alter table public.assistant_runs enable row level security;

create table if not exists public.assistant_actions (
  id bigint generated always as identity primary key,
  run_id uuid references public.assistant_runs(id) on delete set null,
  user_id uuid not null references auth.users(id) on delete cascade,
  action text not null check (action in ('post', 'message', 'profile', 'copy', 'email_app', 'boost_review')),
  target text check (target is null or char_length(target) <= 200),
  created_at timestamptz not null default now()
);
create index if not exists assistant_actions_user_idx on public.assistant_actions (user_id, created_at desc);
alter table public.assistant_actions enable row level security;
