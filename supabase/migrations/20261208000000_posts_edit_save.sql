-- Home feed: edit posts ("Edited" label) and save posts for later.
-- Safe to run more than once. No existing data is changed or deleted.
begin;

-- When a post was last edited (null = never edited).
alter table public.posts add column if not exists edited_at timestamptz;

-- Posts a member has saved (bookmarked) to read later.
create table if not exists public.saved_posts (
  user_id    uuid not null references auth.users (id) on delete cascade,
  post_id    uuid not null references public.posts (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, post_id)
);
create index if not exists saved_posts_user_idx on public.saved_posts (user_id, created_at desc);

alter table public.saved_posts enable row level security;

-- Members can only see and change their own saved posts.
do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'saved_posts' and policyname = 'saved posts: own rows') then
    create policy "saved posts: own rows" on public.saved_posts
      for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
  end if;
end $$;

grant select, insert, delete on public.saved_posts to authenticated;
grant all on public.saved_posts to service_role;
revoke all on public.saved_posts from anon;

commit;

-- Check: edited_at column exists and saved_posts has RLS on.
select
  exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'posts' and column_name = 'edited_at') as posts_edited_at,
  (select relrowsecurity from pg_class where oid = 'public.saved_posts'::regclass) as saved_posts_rls;
