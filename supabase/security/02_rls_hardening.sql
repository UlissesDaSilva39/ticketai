-- GRID Row Level Security hardening for profiles, tracks, messages and conversations.
--
-- SAFE TO RUN MORE THAN ONCE. It never drops or replaces an existing policy and
-- never deletes data. For each table and each action (read / add / change / delete)
-- it only adds a GRID policy when the table has NO policy for that action yet, then
-- switches RLS on. It reads the real column names first and skips anything it
-- can't match, printing a NOTICE instead.
--
-- Run 01_rls_audit.sql first and keep its output. Then run this, then run the audit
-- again and compare. Test the site (profile edit, upload a track, send a message)
-- straight after. To undo one table: alter table public.<name> disable row level security;
--
-- Rules created (spec):
--   SELECT  public rows, or your own private rows
--   INSERT  only as yourself
--   UPDATE  only rows you own   (auth.uid() = owner)
--   DELETE  only rows you own
-- GRID's server uses the service key, which is not affected by RLS.

create or replace function pg_temp.has_col(t text, c text) returns boolean language sql stable as $$
  select exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = t and column_name = c)
$$;

create or replace function pg_temp.has_policy(t text, command text) returns boolean language sql stable as $$
  select exists (select 1 from pg_policies where schemaname = 'public' and tablename = t and (cmd = command or cmd = 'ALL'))
$$;

-- Adds one policy unless that table already has a policy for that command.
create or replace function pg_temp.add_policy(t text, command text, rule text, kind text default 'using') returns void language plpgsql as $$
declare pname text := format('grid_%s_%s', t, lower(command));
begin
  if pg_temp.has_policy(t, command) then
    raise notice '% %: existing policy kept, nothing added', t, command;
    return;
  end if;
  if kind = 'check' then
    execute format('create policy %I on public.%I for %s to authenticated with check (%s)', pname, t, command, rule);
  elsif command = 'UPDATE' then
    execute format('create policy %I on public.%I for update to authenticated using (%s) with check (%s)', pname, t, rule, rule);
  elsif command = 'SELECT' then
    execute format('create policy %I on public.%I for select to anon, authenticated using (%s)', pname, t, rule);
  else
    execute format('create policy %I on public.%I for %s to authenticated using (%s)', pname, t, command, rule);
  end if;
  raise notice '% %: added policy % (%)', t, command, pname, rule;
end $$;

do $$
declare
  owner_rule text;
  read_rule text;
begin
  ---------------------------------------------------------------- profiles (one row per user, id = auth user id)
  if to_regclass('public.profiles') is not null and pg_temp.has_col('profiles', 'id') then
    read_rule := case when pg_temp.has_col('profiles', 'is_public') then 'coalesce(is_public, true) or auth.uid() = id' else 'true' end;
    perform pg_temp.add_policy('profiles', 'SELECT', read_rule);
    perform pg_temp.add_policy('profiles', 'INSERT', 'auth.uid() = id', 'check');
    perform pg_temp.add_policy('profiles', 'UPDATE', 'auth.uid() = id');
    perform pg_temp.add_policy('profiles', 'DELETE', 'auth.uid() = id');
    alter table public.profiles enable row level security;
  else
    raise notice 'profiles: table or id column missing, skipped';
  end if;

  ---------------------------------------------------------------- tracks (owned via user_id, or via the artist's owner)
  if to_regclass('public.tracks') is not null then
    owner_rule := case
      when pg_temp.has_col('tracks', 'user_id') then 'auth.uid() = user_id'
      when pg_temp.has_col('tracks', 'owner_id') then 'auth.uid() = owner_id'
      when pg_temp.has_col('tracks', 'artist_id') and pg_temp.has_col('artists', 'owner_id')
        then 'exists (select 1 from public.artists a where a.id = tracks.artist_id and a.owner_id = auth.uid())'
    end;
    if owner_rule is null then
      raise notice 'tracks: no owner column found (user_id / owner_id / artist_id), skipped';
    else
      read_rule := case
        when pg_temp.has_col('tracks', 'is_public') then format('coalesce(is_public, true) or %s', owner_rule)
        when pg_temp.has_col('tracks', 'visibility') then format('visibility = ''public'' or %s', owner_rule)
        else 'true' end;
      perform pg_temp.add_policy('tracks', 'SELECT', read_rule);
      perform pg_temp.add_policy('tracks', 'INSERT', owner_rule, 'check');
      perform pg_temp.add_policy('tracks', 'UPDATE', owner_rule);
      perform pg_temp.add_policy('tracks', 'DELETE', owner_rule);
      alter table public.tracks enable row level security;
    end if;
  end if;

  ---------------------------------------------------------------- conversations (two participants)
  if to_regclass('public.conversations') is not null and pg_temp.has_col('conversations', 'participant_a') and pg_temp.has_col('conversations', 'participant_b') then
    owner_rule := 'auth.uid() in (participant_a, participant_b)';
    perform pg_temp.add_policy('conversations', 'SELECT', owner_rule);
    perform pg_temp.add_policy('conversations', 'INSERT', owner_rule, 'check');
    perform pg_temp.add_policy('conversations', 'UPDATE', owner_rule); -- marks "last read"
    alter table public.conversations enable row level security;
  else
    raise notice 'conversations: participant_a / participant_b not found, skipped';
  end if;

  ---------------------------------------------------------------- messages (private: only the two people in the conversation)
  if to_regclass('public.messages') is not null and pg_temp.has_col('messages', 'sender_id') and pg_temp.has_col('messages', 'conversation_id')
     and pg_temp.has_col('conversations', 'participant_a') then
    read_rule := 'exists (select 1 from public.conversations c where c.id = messages.conversation_id and auth.uid() in (c.participant_a, c.participant_b))';
    perform pg_temp.add_policy('messages', 'SELECT', read_rule);
    perform pg_temp.add_policy('messages', 'INSERT', format('auth.uid() = sender_id and %s', read_rule), 'check');
    perform pg_temp.add_policy('messages', 'UPDATE', read_rule); -- read receipts
    perform pg_temp.add_policy('messages', 'DELETE', 'auth.uid() = sender_id');
    alter table public.messages enable row level security;
  else
    raise notice 'messages: sender_id / conversation_id not found, skipped';
  end if;
end $$;

-- Logged-out visitors must never write to these tables.
do $$
declare t text;
begin
  foreach t in array array['profiles', 'tracks', 'messages', 'conversations'] loop
    if to_regclass('public.' || t) is not null then
      execute format('revoke insert, update, delete, truncate on public.%I from anon', t);
    end if;
  end loop;
end $$;

-- Result: RLS status and policies for the four tables.
select tablename, policyname, cmd, qual as using_rule, with_check
from pg_policies
where schemaname = 'public' and tablename in ('profiles', 'tracks', 'messages', 'conversations')
order by tablename, cmd;
