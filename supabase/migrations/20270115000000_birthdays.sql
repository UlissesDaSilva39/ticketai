-- GRID Messages: optional birthdays for "Celebrate your people".
-- Day and month only (never the year). Off unless the member adds it, and only shown to people
-- they already know on GRID (a conversation, or following each other).
-- Kept in its own table with no policies, so it can't be read through the public profiles table.
-- Only adds a table; nothing is dropped or deleted. Safe to run more than once.

create table if not exists public.profile_birthdays (
  user_id     uuid primary key references auth.users (id) on delete cascade,
  month       smallint not null check (month between 1 and 12),
  day         smallint not null check (day between 1 and 31),
  visible     boolean not null default true,
  updated_at  timestamptz not null default now()
);
create index if not exists profile_birthdays_date_idx on public.profile_birthdays (month, day) where visible;
alter table public.profile_birthdays enable row level security;

-- No policies: only GRID's server reads and writes it.

-- Quick check: one row, rls = true
select relname as table_name, relrowsecurity as rls from pg_class
where relnamespace = 'public'::regnamespace and relname = 'profile_birthdays';
