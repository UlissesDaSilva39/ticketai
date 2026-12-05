-- GRID Business: a team booking calendar (holds, confirmed bookings,
-- studio time, travel…) and contracts whose every edit is kept as a
-- numbered version that can't be changed afterwards.
-- Safe to run more than once. Creates only; never drops or deletes data.
-- Server-only tables (RLS on, no policies): the app checks team roles.

create table if not exists public.org_bookings (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.orgs(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 160),
  kind text not null default 'gig' check (kind in ('gig', 'hold', 'studio', 'rehearsal', 'release', 'travel', 'meeting', 'other')),
  status text not null default 'pencil' check (status in ('pencil', 'confirmed', 'cancelled')),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  resource text check (resource is null or char_length(resource) <= 120),   -- the artist, room or person that can't be double-booked
  location text check (location is null or char_length(location) <= 160),
  contact_id uuid references public.org_contacts(id) on delete set null,
  fee_pence integer check (fee_pence is null or (fee_pence >= 0 and fee_pence <= 100000000)),
  notes text check (notes is null or char_length(notes) <= 4000),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at > starts_at and ends_at - starts_at <= interval '31 days')
);
create index if not exists org_bookings_org_time_idx on public.org_bookings (org_id, starts_at);
alter table public.org_bookings enable row level security;

create table if not exists public.org_contracts (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.orgs(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 160),
  contact_id uuid references public.org_contacts(id) on delete set null,
  booking_id uuid references public.org_bookings(id) on delete set null,
  status text not null default 'draft' check (status in ('draft', 'sent', 'signed', 'cancelled')),
  current_version integer not null default 0,
  sent_version integer,
  signed_version integer,
  signed_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists org_contracts_org_idx on public.org_contracts (org_id, updated_at desc);
alter table public.org_contracts enable row level security;

create table if not exists public.org_contract_versions (
  id bigint generated always as identity primary key,
  org_id uuid not null references public.orgs(id) on delete cascade,
  contract_id uuid not null references public.org_contracts(id) on delete cascade,
  version integer not null check (version >= 1),
  body text not null check (char_length(body) between 1 and 60000),
  note text check (note is null or char_length(note) <= 300),
  author_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (contract_id, version)
);
alter table public.org_contract_versions enable row level security;

-- Versions are permanent. Only deleting the whole contract (or organisation) removes them.
create or replace function public.contract_versions_are_permanent()
returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' and not exists (select 1 from public.org_contracts where id = old.contract_id) then return old; end if;
  raise exception 'Contract versions are permanent: save a new version instead.';
end $$;
create or replace trigger org_contract_versions_no_change before update or delete on public.org_contract_versions
  for each row execute function public.contract_versions_are_permanent();

-- A signed contract can't get new versions.
create or replace function public.contract_no_edit_after_signing()
returns trigger language plpgsql as $$
begin
  if exists (select 1 from public.org_contracts c where c.id = new.contract_id and c.status in ('signed', 'cancelled')) then
    raise exception 'CONTRACT_LOCKED: this contract is signed or cancelled.';
  end if;
  return new;
end $$;
create or replace trigger org_contract_versions_locked before insert on public.org_contract_versions
  for each row execute function public.contract_no_edit_after_signing();
