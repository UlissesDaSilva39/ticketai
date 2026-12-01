-- GRID plan engine: optional overrides for what each plan unlocks.
-- The built-in values live in lib/entitlements/catalog.ts. A row here replaces
-- one value for one plan without a code change (takes effect within a minute).
-- Example: let Pro members run 5 groups instead of 3:
--   insert into public.plan_features (plan, feature_key, value) values ('pro', 'groups_owned', '5')
--   on conflict (plan, feature_key) do update set value = excluded.value, enabled = true;
-- Use 'unlimited' for no limit, and true/false for on/off features.
-- Safe to run more than once. No existing data is changed.
begin;

create table if not exists public.plan_features (
  plan        text not null check (plan in ('free', 'pro', 'premium')),
  feature_key text not null check (feature_key ~ '^[a-z_]{3,60}$'),
  value       jsonb not null,
  enabled     boolean not null default true,
  note        text,
  updated_at  timestamptz not null default now(),
  primary key (plan, feature_key)
);

-- Only GRID's server reads this (RLS on, no public policies).
alter table public.plan_features enable row level security;
grant all on public.plan_features to service_role;
revoke all on public.plan_features from anon, authenticated;

commit;

select count(*) as overrides from public.plan_features;
