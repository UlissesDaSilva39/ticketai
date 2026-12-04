-- Shop in the feed, part D1: "Sell" posts carry one item the member already
-- sells on GRID (marketplace listing, gear, service, licence or event tickets).
-- Also allows the "wanted" post type used by part D2.
-- Run after 20261228000000_post_types.sql. Safe to run more than once.
-- Never deletes data. It replaces the post-type check (a rule, not data)
-- so it also allows 'sell' and 'wanted'.

do $$
begin
  if to_regclass('public.posts') is null then return; end if;
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'posts' and column_name = 'post_type') then
    raise exception 'Run 20261228000000_post_types.sql first.';
  end if;
  alter table public.posts drop constraint if exists posts_type_check;
  alter table public.posts add constraint posts_type_check
    check (post_type in ('update', 'release', 'gig', 'looking_for', 'poll', 'sell', 'wanted'));

  alter table public.posts add column if not exists item_kind text;
  alter table public.posts add column if not exists item_id uuid;
  if not exists (select 1 from pg_constraint where conname = 'posts_item_check') then
    alter table public.posts add constraint posts_item_check check (
      (item_kind is null and item_id is null)
      or (item_kind in ('listing', 'gear', 'service', 'licence', 'event') and item_id is not null));
  end if;
end $$;
create index if not exists posts_item_idx on public.posts (item_kind, item_id) where item_id is not null;
