-- Home composer upgrade, part C: who can see a post, and scheduled posts.
-- Run after 20261229000000_polls_looking_for.sql.
--   audience: 'everyone' (default, as today), 'followers', or 'backstage' (paying Backstage members).
--   publish_at: a scheduled post stays hidden (except from its author) until this time.
-- The database enforces this on every read made with a member's login.
-- Safe to run more than once. Adds columns, a function and policies; never drops or deletes data.

do $$
begin
  if to_regclass('public.posts') is null then return; end if;
  alter table public.posts add column if not exists audience text not null default 'everyone';
  alter table public.posts add column if not exists publish_at timestamptz;
  if not exists (select 1 from pg_constraint where conname = 'posts_audience_check') then
    alter table public.posts add constraint posts_audience_check check (audience in ('everyone', 'followers', 'backstage'));
  end if;
end $$;
create index if not exists posts_publish_at_idx on public.posts (publish_at) where publish_at is not null;

-- Can `viewer` see a post by `author` with this audience and publish time?
create or replace function public.post_visible_to(author uuid, aud text, pub timestamptz, viewer uuid)
returns boolean language plpgsql stable security definer set search_path = public as $$
begin
  if viewer is not null and viewer = author then return true; end if;
  if pub is not null and pub > now() then return false; end if;
  if coalesce(aud, 'everyone') = 'everyone' then return true; end if;
  if viewer is null then return false; end if;
  if aud = 'followers' then
    return exists (select 1 from public.follows f where f.follower_id = viewer and f.target_id = author and f.target_type = 'user');
  end if;
  if aud = 'backstage' then
    return exists (select 1 from public.backstage_members m where m.fan_id = viewer and m.artist_id = author and m.status in ('active', 'trialing', 'past_due'));
  end if;
  return false;
end $$;

do $$
declare rls_on boolean;
begin
  if to_regclass('public.posts') is null then return; end if;
  select relrowsecurity into rls_on from pg_class where oid = 'public.posts'::regclass;
  -- If row security was off, switch it on with rules that keep today's behaviour:
  -- anyone can read, members can only add, change or delete their own posts.
  if not rls_on then
    alter table public.posts enable row level security;
    if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'posts' and policyname = 'posts: anyone can read') then
      create policy "posts: anyone can read" on public.posts for select using (true);
    end if;
    if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'posts' and policyname = 'posts: add own') then
      create policy "posts: add own" on public.posts for insert with check (auth.uid() = author_id);
    end if;
    if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'posts' and policyname = 'posts: change own') then
      create policy "posts: change own" on public.posts for update using (auth.uid() = author_id);
    end if;
    if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'posts' and policyname = 'posts: delete own') then
      create policy "posts: delete own" on public.posts for delete using (auth.uid() = author_id);
    end if;
  end if;
  -- On top of whatever read rules exist: hide followers-only, Backstage-only and scheduled posts.
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'posts' and policyname = 'posts: audience and schedule') then
    create policy "posts: audience and schedule" on public.posts as restrictive for select
      using (public.post_visible_to(author_id, audience, publish_at, auth.uid()));
  end if;
end $$;
