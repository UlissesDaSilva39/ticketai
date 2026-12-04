-- Home composer upgrade, part B: polls and "Looking for" posts.
-- Run after 20261228000000_post_types.sql.
-- Safe to run more than once. Adds columns and one table; never drops or deletes data.

do $$
begin
  if to_regclass('public.posts') is null then return; end if;
  alter table public.posts add column if not exists poll_options text[];
  alter table public.posts add column if not exists poll_closes_at timestamptz;
  alter table public.posts add column if not exists looking_roles text[];
  alter table public.posts add column if not exists looking_where text;
  alter table public.posts add column if not exists looking_when text;
  alter table public.posts add column if not exists looking_budget text;
  if not exists (select 1 from pg_constraint where conname = 'posts_poll_check') then
    alter table public.posts add constraint posts_poll_check check (
      poll_options is null or (cardinality(poll_options) between 2 and 4 and poll_closes_at is not null));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'posts_looking_check') then
    alter table public.posts add constraint posts_looking_check check (
      (looking_roles is null or cardinality(looking_roles) between 1 and 6)
      and (looking_where is null or char_length(looking_where) <= 80)
      and (looking_when is null or char_length(looking_when) <= 80)
      and (looking_budget is null or char_length(looking_budget) <= 80));
  end if;
end $$;

-- One vote per member per poll (they can change it until the poll closes).
create table if not exists public.post_poll_votes (
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  option_idx smallint not null check (option_idx between 0 and 3),
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);
create index if not exists post_poll_votes_post_idx on public.post_poll_votes (post_id);
alter table public.post_poll_votes enable row level security; -- server-only: no policies

-- Votes only count while the poll is open, and only for an option that exists.
create or replace function public.poll_vote_check()
returns trigger language plpgsql as $$
declare opts text[]; closes timestamptz;
begin
  select poll_options, poll_closes_at into opts, closes from public.posts where id = new.post_id;
  if opts is null then raise exception 'POLL_NOT_FOUND: this post is not a poll.'; end if;
  if closes <= now() then raise exception 'POLL_CLOSED: this poll has closed.'; end if;
  if new.option_idx >= cardinality(opts) then raise exception 'POLL_OPTION: that option does not exist.'; end if;
  return new;
end $$;
create or replace trigger post_poll_votes_check before insert or update on public.post_poll_votes
  for each row execute function public.poll_vote_check();
