-- GRID Support: "Talk to a person" requests, the team's bookable hours, and
-- booked calls. Safe to run more than once; creates only, never drops.
-- All three tables are server-only (service role); RLS is on with no policies.

create table if not exists public.support_requests (
  id uuid primary key default gen_random_uuid(),
  ref text not null unique,
  user_id uuid references auth.users(id) on delete set null,
  name text not null,
  email text not null,
  question text not null,
  transcript jsonb not null default '[]'::jsonb,
  summary text,
  topic text,
  urgency text not null default 'normal' check (urgency in ('low', 'normal', 'high')),
  status text not null default 'open' check (status in ('open', 'answered', 'closed')),
  reply text,
  replied_at timestamptz,
  replied_by uuid references auth.users(id) on delete set null,
  ip_hash text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists support_requests_status_idx on public.support_requests (status, created_at desc);
alter table public.support_requests enable row level security;

-- Weekly hours the team can take calls (London time). 0 = Sunday … 6 = Saturday.
create table if not exists public.support_availability (
  id uuid primary key default gen_random_uuid(),
  weekday smallint not null check (weekday between 0 and 6),
  start_time time not null,
  end_time time not null,
  slot_minutes smallint not null default 30 check (slot_minutes in (15, 20, 30, 45, 60)),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  check (end_time > start_time)
);
alter table public.support_availability enable row level security;

-- Starting hours (Mon–Fri, 10:00–16:00, 30-minute calls) only if none are set yet.
-- Admins change them in Admin → Support.
insert into public.support_availability (weekday, start_time, end_time, slot_minutes)
select d, '10:00', '16:00', 30
from generate_series(1, 5) as d
where not exists (select 1 from public.support_availability);

create table if not exists public.support_bookings (
  id uuid primary key default gen_random_uuid(),
  request_id uuid references public.support_requests(id) on delete set null,
  user_id uuid references auth.users(id) on delete set null,
  name text not null,
  email text not null,
  topic text,
  notes text,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  status text not null default 'booked' check (status in ('booked', 'cancelled', 'done')),
  created_at timestamptz not null default now()
);
-- One booking per time slot (cancelled ones free the slot again).
create unique index if not exists support_bookings_slot_uniq on public.support_bookings (starts_at) where status = 'booked';
create index if not exists support_bookings_starts_idx on public.support_bookings (starts_at);
alter table public.support_bookings enable row level security;
