-- GRID Business: organisations (labels, venues, promoters, management,
-- agencies, studios…), their team members with roles, and a permanent
-- activity log of team changes.
-- Safe to run more than once. Creates only; never drops or deletes data.
-- Server-only tables (RLS on, no policies): the app checks roles on every request.

create table if not exists public.orgs (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 80),
  slug text not null unique check (slug ~ '^[a-z0-9](?:[a-z0-9-]{1,38})[a-z0-9]$'),
  kind text not null default 'other' check (kind in ('label', 'venue', 'promoter', 'management', 'agency', 'studio', 'collective', 'publisher', 'other')),
  city text check (city is null or char_length(city) <= 80),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.orgs enable row level security;

create table if not exists public.org_members (
  org_id uuid not null references public.orgs(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('owner', 'admin', 'member', 'viewer')),
  status text not null default 'invited' check (status in ('invited', 'active')),
  invited_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  joined_at timestamptz,
  primary key (org_id, user_id)
);
create index if not exists org_members_user_idx on public.org_members (user_id, status);
alter table public.org_members enable row level security;

-- Permanent record of team changes (who invited, removed, changed roles…).
create table if not exists public.org_activity (
  id bigint generated always as identity primary key,
  org_id uuid not null references public.orgs(id) on delete cascade,
  actor_id uuid,
  action text not null check (char_length(action) <= 60),
  subject_id uuid,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists org_activity_org_idx on public.org_activity (org_id, id desc);
alter table public.org_activity enable row level security;

create or replace function public.org_activity_is_permanent()
returns trigger language plpgsql as $$
begin
  -- Deleting a whole organisation removes its log with it; single entries can't be edited or removed.
  if tg_op = 'DELETE' and not exists (select 1 from public.orgs where id = old.org_id) then return old; end if;
  raise exception 'The team activity log is permanent: entries cannot be changed or deleted.';
end $$;
create or replace trigger org_activity_no_change before update or delete on public.org_activity
  for each row execute function public.org_activity_is_permanent();

-- An organisation always keeps at least one active owner.
create or replace function public.org_keep_an_owner()
returns trigger language plpgsql as $$
declare oid uuid := coalesce(old.org_id, new.org_id);
begin
  if not exists (select 1 from public.orgs where id = oid) then return coalesce(new, old); end if;
  if (tg_op = 'DELETE' or new.role <> 'owner' or new.status <> 'active') and old.role = 'owner' and old.status = 'active'
     and not exists (select 1 from public.org_members m where m.org_id = oid and m.role = 'owner' and m.status = 'active' and m.user_id <> old.user_id) then
    raise exception 'ORG_NEEDS_OWNER: make someone else the owner first.';
  end if;
  return coalesce(new, old);
end $$;
create or replace trigger org_members_keep_owner before update or delete on public.org_members
  for each row execute function public.org_keep_an_owner();
