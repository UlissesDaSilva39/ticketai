-- Rights: songs (works) and recordings (masters) kept separate, each with
-- its own splits; evidence before anything is "verified"; disputed claims
-- kept apart; and a permanent history of every change.
-- Safe to run more than once. Creates only; never drops or deletes data.
-- Server-only tables (RLS on, no policies): the app checks who can see what.

create table if not exists public.rights_works (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  iswc text check (iswc is null or iswc ~ '^T[0-9]{10}$'),
  alt_titles text check (alt_titles is null or char_length(alt_titles) <= 300),
  notes text check (notes is null or char_length(notes) <= 2000),
  status text not null default 'draft' check (status in ('draft', 'pending', 'verified', 'rejected')),
  disputed boolean not null default false,
  conflict_with uuid,
  decision_note text check (decision_note is null or char_length(decision_note) <= 1000),
  last_actor uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists rights_works_owner_idx on public.rights_works (owner_id, created_at desc);
create index if not exists rights_works_iswc_idx on public.rights_works (iswc) where iswc is not null;
alter table public.rights_works enable row level security;

create table if not exists public.rights_recordings (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  artist_name text check (artist_name is null or char_length(artist_name) <= 200),
  isrc text check (isrc is null or isrc ~ '^[A-Z]{2}[A-Z0-9]{3}[0-9]{7}$'),
  work_id uuid references public.rights_works(id) on delete set null,   -- the song this is a recording of
  release_date date,
  label text check (label is null or char_length(label) <= 200),
  notes text check (notes is null or char_length(notes) <= 2000),
  status text not null default 'draft' check (status in ('draft', 'pending', 'verified', 'rejected')),
  disputed boolean not null default false,
  conflict_with uuid,
  decision_note text check (decision_note is null or char_length(decision_note) <= 1000),
  last_actor uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists rights_recordings_owner_idx on public.rights_recordings (owner_id, created_at desc);
create index if not exists rights_recordings_isrc_idx on public.rights_recordings (isrc) where isrc is not null;
alter table public.rights_recordings enable row level security;

-- Who owns what share. Song splits and master splits each add up to 100%.
create table if not exists public.rights_shares (
  id uuid primary key default gen_random_uuid(),
  asset_type text not null check (asset_type in ('work', 'recording')),
  asset_id uuid not null,
  party_name text not null check (char_length(party_name) between 1 and 120),
  member_id uuid references auth.users(id) on delete set null,          -- when the person is on GRID
  role text not null check (role in ('writer', 'composer', 'lyricist', 'publisher', 'master_owner', 'label', 'artist', 'producer')),
  share_pct numeric(5,2) not null check (share_pct > 0 and share_pct <= 100),
  pro text check (pro is null or char_length(pro) <= 40),                -- e.g. PRS, ASCAP
  ipi text check (ipi is null or ipi ~ '^[0-9]{9,11}$'),
  last_actor uuid,
  created_at timestamptz not null default now()
);
create index if not exists rights_shares_asset_idx on public.rights_shares (asset_type, asset_id);
create index if not exists rights_shares_member_idx on public.rights_shares (member_id) where member_id is not null;
alter table public.rights_shares enable row level security;

create table if not exists public.rights_evidence (
  id uuid primary key default gen_random_uuid(),
  asset_type text not null check (asset_type in ('work', 'recording')),
  asset_id uuid not null,
  kind text not null check (kind in ('split_sheet', 'contract', 'registration', 'session_files', 'release', 'other')),
  description text check (description is null or char_length(description) <= 300),
  url text check (url is null or (char_length(url) <= 500 and url ~ '^https://')),
  file_path text check (file_path is null or char_length(file_path) <= 300),  -- in the private rights-evidence bucket
  added_by uuid references auth.users(id) on delete set null,
  last_actor uuid,
  created_at timestamptz not null default now(),
  check (url is not null or file_path is not null)
);
create index if not exists rights_evidence_asset_idx on public.rights_evidence (asset_type, asset_id);
alter table public.rights_evidence enable row level security;

-- Permanent history of every change to the four tables above.
create table if not exists public.rights_history (
  id bigint generated always as identity primary key,
  asset_type text not null,
  asset_id uuid not null,
  actor_id uuid,
  action text not null,
  before jsonb,
  after jsonb,
  created_at timestamptz not null default now()
);
create index if not exists rights_history_asset_idx on public.rights_history (asset_type, asset_id, id);
alter table public.rights_history enable row level security;

create or replace function public.rights_history_is_permanent()
returns trigger language plpgsql as $$
begin
  raise exception 'Rights history is permanent: entries cannot be changed or deleted.';
end $$;
create or replace trigger rights_history_no_change before update or delete on public.rights_history
  for each row execute function public.rights_history_is_permanent();

-- Writes the history row for any change to works, recordings, shares or evidence.
create or replace function public.rights_log()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  rec jsonb := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  atype text; aid uuid;
begin
  if tg_table_name = 'rights_works' then atype := 'work'; aid := (rec->>'id')::uuid;
  elsif tg_table_name = 'rights_recordings' then atype := 'recording'; aid := (rec->>'id')::uuid;
  else atype := rec->>'asset_type'; aid := (rec->>'asset_id')::uuid;
  end if;
  insert into public.rights_history (asset_type, asset_id, actor_id, action, before, after)
  values (atype, aid, (rec->>'last_actor')::uuid,
    lower(tg_op) || ':' || replace(tg_table_name, 'rights_', ''),
    case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) - 'last_actor' end,
    case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) - 'last_actor' end);
  return case when tg_op = 'DELETE' then old else new end;
end $$;

-- "Verified" needs evidence, splits that add up to 100%, and no open dispute.
create or replace function public.rights_check_verify()
returns trigger language plpgsql security definer set search_path = public as $$
declare atype text := case when tg_table_name = 'rights_works' then 'work' else 'recording' end; total numeric;
begin
  if new.status = 'verified' and (tg_op = 'INSERT' or old.status is distinct from 'verified') then
    if new.disputed then
      raise exception 'RIGHTS_DISPUTED: resolve the dispute before verifying.';
    end if;
    if not exists (select 1 from public.rights_evidence e where e.asset_type = atype and e.asset_id = new.id) then
      raise exception 'RIGHTS_NO_EVIDENCE: add evidence before verifying.';
    end if;
    select coalesce(sum(share_pct), 0) into total from public.rights_shares s where s.asset_type = atype and s.asset_id = new.id;
    if total <> 100 then
      raise exception 'RIGHTS_SPLITS: splits must add up to 100%% (now %).', total;
    end if;
  end if;
  new.updated_at := now();
  return new;
end $$;

do $$
declare t text;
begin
  foreach t in array array['rights_works', 'rights_recordings'] loop
    execute format('create or replace trigger rights_verify_rules before insert or update on public.%I for each row execute function public.rights_check_verify()', t);
  end loop;
  foreach t in array array['rights_works', 'rights_recordings', 'rights_shares', 'rights_evidence'] loop
    execute format('create or replace trigger rights_history_log after insert or update or delete on public.%I for each row execute function public.rights_log()', t);
  end loop;
end $$;

-- Private storage for evidence files (contracts, split sheets...). Read through the app only.
insert into storage.buckets (id, name, public, file_size_limit)
values ('rights-evidence', 'rights-evidence', false, 26214400)
on conflict (id) do nothing;
