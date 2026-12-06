-- Shop in the feed, part D2: "Wanted" posts (buyers say what they want, the
-- budget and when they need it). Run after 20261231000000_shop_posts.sql.
-- Safe to run more than once. Adds columns only; never drops or deletes data.

do $$
begin
  if to_regclass('public.posts') is null then return; end if;
  alter table public.posts add column if not exists wanted_kind text;
  alter table public.posts add column if not exists wanted_licence text;
  alter table public.posts add column if not exists wanted_budget_pence integer;
  alter table public.posts add column if not exists wanted_by date;
  if not exists (select 1 from pg_constraint where conname = 'posts_wanted_check') then
    alter table public.posts add constraint posts_wanted_check check (
      (wanted_kind is null or wanted_kind in ('beat', 'licence', 'service', 'sample_pack', 'gear', 'merch'))
      and (wanted_licence is null or wanted_licence in ('creator', 'commercial', 'sync'))
      and (wanted_budget_pence is null or wanted_budget_pence between 100 and 10000000));
  end if;
end $$;
