-- GRID Network marketplace: Featured job posts and the "friend upgraded" invite reward.
-- Only adds a column, a table and two columns; widens one list of allowed values.
-- Nothing is dropped or deleted. Safe to run more than once.

-- 1) Featured job posts: pinned at the top of Jobs until this time.
alter table public.opportunities add column if not exists featured_until timestamptz;
create index if not exists opportunities_featured_idx on public.opportunities (featured_until desc) where featured_until is not null;

-- 2) Payments for featuring a post.
create table if not exists public.opportunity_features (
  id                    uuid primary key default gen_random_uuid(),
  opportunity_id        uuid not null references public.opportunities (id) on delete cascade,
  buyer_id              uuid not null references auth.users (id) on delete cascade,
  plan                  text not null check (plan in ('7d', '14d', '30d')),
  days                  smallint not null check (days between 1 and 60),
  amount_pence          integer not null check (amount_pence > 0),
  status                text not null default 'pending' check (status in ('pending', 'paid', 'cancelled')),
  stripe_session_id     text unique,
  stripe_payment_intent text,
  created_at            timestamptz not null default now(),
  paid_at               timestamptz,
  ends_at               timestamptz
);
create index if not exists opportunity_features_buyer_idx on public.opportunity_features (buyer_id, created_at desc);
alter table public.opportunity_features enable row level security;
-- No policies: only GRID's server reads and writes it.

-- 3) Invite reward: when a friend you invited starts paying for Pro or Premium, you get a free month.
--    Recorded on the referral so it's given once per friend.
alter table public.referrals add column if not exists upgrade_rewarded_at timestamptz;
do $$
begin
  if exists (select 1 from pg_constraint where conname = 'pro_grants_source_check' and conrelid = 'public.pro_grants'::regclass) then
    alter table public.pro_grants drop constraint pro_grants_source_check;
  end if;
  alter table public.pro_grants add constraint pro_grants_source_check check (source in ('referral', 'admin', 'referral_upgrade'));
end $$;

-- Quick check: featured_until column, the new table (rls = true) and the referral column
select 'opportunities.featured_until' as item, count(*) > 0 as ok from information_schema.columns where table_schema = 'public' and table_name = 'opportunities' and column_name = 'featured_until'
union all select 'opportunity_features rls', relrowsecurity from pg_class where relnamespace = 'public'::regnamespace and relname = 'opportunity_features'
union all select 'referrals.upgrade_rewarded_at', count(*) > 0 from information_schema.columns where table_schema = 'public' and table_name = 'referrals' and column_name = 'upgrade_rewarded_at';
