-- Home composer upgrade, part A: post types (update, new release, gig,
-- looking for, poll), a link player (Spotify / YouTube / SoundCloud), one
-- button per post, credits, genres/#tags, release date and @mentions.
-- Old posts are untouched: they count as "update" and show as before.
-- Safe to run more than once. Adds columns only; never drops or deletes data.

do $$
begin
  if to_regclass('public.posts') is null then return; end if;
  alter table public.posts add column if not exists post_type text not null default 'update';
  alter table public.posts add column if not exists link_url text;
  alter table public.posts add column if not exists cta_kind text;
  alter table public.posts add column if not exists cta_url text;
  alter table public.posts add column if not exists credits text;
  alter table public.posts add column if not exists tags text[];
  alter table public.posts add column if not exists release_date date;
  alter table public.posts add column if not exists mentions uuid[];

  if not exists (select 1 from pg_constraint where conname = 'posts_type_check') then
    alter table public.posts add constraint posts_type_check check (post_type in ('update', 'release', 'gig', 'looking_for', 'poll'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'posts_link_check') then
    alter table public.posts add constraint posts_link_check check (link_url is null or (char_length(link_url) <= 300 and link_url ~ '^https://'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'posts_cta_check') then
    alter table public.posts add constraint posts_cta_check check (
      (cta_kind is null or cta_kind in ('listen', 'presave', 'buy', 'tickets', 'interested', 'vote', 'book'))
      and (cta_url is null or (char_length(cta_url) <= 300 and (cta_url ~ '^https://' or cta_url ~ '^/[^/\\]'))));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'posts_extras_check') then
    alter table public.posts add constraint posts_extras_check check (
      (credits is null or char_length(credits) <= 200)
      and (tags is null or cardinality(tags) <= 8)
      and (mentions is null or cardinality(mentions) <= 10));
  end if;
end $$;

create index if not exists posts_type_idx on public.posts (post_type, created_at desc);
create index if not exists posts_tags_idx on public.posts using gin (tags);
