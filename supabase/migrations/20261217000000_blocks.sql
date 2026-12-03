-- Block an account. When A blocks B, neither can message the other, send a
-- connection request, or follow the other, and they stop seeing each other's
-- posts. The rules below sit in the database, so every part of the app
-- obeys them, including screens that write to the database directly.
-- Safe to run more than once. Creates only; never drops or deletes data.

create table if not exists public.user_blocks (
  blocker_id uuid not null references auth.users(id) on delete cascade,
  blocked_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);
create index if not exists user_blocks_blocked_idx on public.user_blocks (blocked_id);
alter table public.user_blocks enable row level security;

-- Members can see the list of people THEY blocked. Adding and removing goes
-- through the app's API (service role). Nobody can see who blocked them.
do $$ begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'user_blocks' and policyname = 'user_blocks_select_own') then
    create policy user_blocks_select_own on public.user_blocks for select using (blocker_id = auth.uid());
  end if;
end $$;

-- True when either person has blocked the other.
create or replace function public.is_blocked_between(a uuid, b uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select a is not null and b is not null and exists (
    select 1 from public.user_blocks
    where (blocker_id = a and blocked_id = b) or (blocker_id = b and blocked_id = a)
  );
$$;
revoke all on function public.is_blocked_between(uuid, uuid) from public;
grant execute on function public.is_blocked_between(uuid, uuid) to authenticated, service_role;

-- Stops new messages, conversations, connection requests and follows between blocked people.
create or replace function public.enforce_user_blocks()
returns trigger language plpgsql security definer set search_path = public as $$
declare a uuid; b uuid;
begin
  if tg_table_name = 'messages' then
    select c.participant_a, c.participant_b into a, b from public.conversations c where c.id = new.conversation_id;
  elsif tg_table_name = 'conversations' then
    a := new.participant_a; b := new.participant_b;
  elsif tg_table_name = 'friendships' then
    a := new.user_id; b := new.friend_id;
  elsif tg_table_name = 'follows' then
    a := new.follower_id; b := new.target_id;
  end if;
  if public.is_blocked_between(a, b) then
    raise exception 'GRID_BLOCKED' using errcode = 'P0001', hint = 'One of these accounts has blocked the other.';
  end if;
  return new;
end $$;

do $$
declare t text;
begin
  foreach t in array array['messages', 'conversations', 'friendships', 'follows'] loop
    if to_regclass('public.' || t) is not null then
      execute format('create or replace trigger grid_enforce_blocks before insert on public.%I for each row execute function public.enforce_user_blocks()', t);
    end if;
  end loop;
end $$;
