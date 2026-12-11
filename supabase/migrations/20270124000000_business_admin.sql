-- GRID Business Admin Center: spending limits, a monthly budget and
-- "ask to spend" approvals for an organisation's team.
-- Safe to run more than once. Creates only; never drops or deletes data.
-- Server-only tables (RLS on, no policies): the app checks roles on every request.

-- One row per organisation: its monthly budget and approval rules.
create table if not exists public.org_settings (
  org_id uuid primary key references public.orgs(id) on delete cascade,
  monthly_budget_pence integer check (monthly_budget_pence is null or monthly_budget_pence between 0 and 100000000),
  default_limit_pence integer not null default 0 check (default_limit_pence between 0 and 100000000),
  ads_need_approval boolean not null default true,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);
alter table public.org_settings enable row level security;

-- How much a team member can spend in one go without asking (null = no limit).
create table if not exists public.org_member_limits (
  org_id uuid not null references public.orgs(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  limit_pence integer check (limit_pence is null or limit_pence between 0 and 100000000),
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (org_id, user_id)
);
alter table public.org_member_limits enable row level security;

-- "Can I spend this?" requests. Team members ask, admins and owners decide.
create table if not exists public.org_spend_requests (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.orgs(id) on delete cascade,
  requester_id uuid references auth.users(id) on delete set null,
  kind text not null check (kind in ('booking', 'ad', 'purchase', 'service', 'other')),
  title text not null check (char_length(title) between 2 and 140),
  amount_pence integer not null check (amount_pence between 1 and 100000000),
  needed_by date,
  note text check (note is null or char_length(note) <= 1000),
  status text not null default 'waiting' check (status in ('waiting', 'approved', 'declined', 'cancelled')),
  auto_approved boolean not null default false,
  decided_by uuid references auth.users(id) on delete set null,
  decided_at timestamptz,
  decision_note text check (decision_note is null or char_length(decision_note) <= 500),
  created_at timestamptz not null default now()
);
create index if not exists org_spend_requests_org_idx on public.org_spend_requests (org_id, status, created_at desc);
create index if not exists org_spend_requests_requester_idx on public.org_spend_requests (requester_id, created_at desc);
alter table public.org_spend_requests enable row level security;
