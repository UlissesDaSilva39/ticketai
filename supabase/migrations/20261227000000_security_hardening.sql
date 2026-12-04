-- Security hardening.
-- 1. Members can't make themselves GRID admins or change their Stripe customer
--    from the browser. (They can still pick artist, fan, promoter… as before.)
--    GRID's own server code and the SQL Editor are not affected.
-- 2. A place to store a member's own Shopify shop address.
-- 3. The Pro waitlist is kept in the database (Vercel can't save files).
-- Safe to run more than once. Creates only; never drops or deletes data.

create or replace function public.profiles_protect_columns()
returns trigger language plpgsql as $$
declare
  who text := coalesce(nullif(current_setting('request.jwt.claim.role', true), ''),
                       nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role');
  n jsonb := to_jsonb(new);
  o jsonb := case when tg_op = 'UPDATE' then to_jsonb(old) else '{}'::jsonb end;
begin
  -- Only requests made by members themselves (browser / logged-in key) are checked.
  if who is distinct from 'authenticated' and who is distinct from 'anon' then
    return new;
  end if;
  if (n ->> 'role') is distinct from (o ->> 'role') and ((n ->> 'role') = 'admin' or (o ->> 'role') = 'admin') then
    raise exception 'PROFILE_PROTECTED: only GRID can change admin access.';
  end if;
  if n ? 'stripe_customer_id' and (n ->> 'stripe_customer_id') is distinct from (o ->> 'stripe_customer_id') then
    raise exception 'PROFILE_PROTECTED: billing details are set by GRID.';
  end if;
  return new;
end $$;

do $$
begin
  if to_regclass('public.profiles') is not null then
    execute 'create or replace trigger profiles_protect_columns before insert or update on public.profiles for each row execute function public.profiles_protect_columns()';
    execute 'alter table public.profiles add column if not exists shopify_domain text check (shopify_domain is null or shopify_domain ~ ''^[a-z0-9][a-z0-9-]{0,60}\.myshopify\.com$'')';
  end if;
end $$;

create table if not exists public.pro_waitlist (
  id bigint generated always as identity primary key,
  email text not null unique check (char_length(email) between 3 and 254),
  role text check (role is null or char_length(role) <= 40),
  monthly_revenue text check (monthly_revenue is null or char_length(monthly_revenue) <= 40),
  created_at timestamptz not null default now()
);
alter table public.pro_waitlist enable row level security; -- server-only: no policies
