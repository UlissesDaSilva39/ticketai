-- GRID Business: shared contacts (a small CRM) and team tasks for each
-- organisation. Contacts can hold other people's details (emails, phones):
-- the organisation decides what to store; GRID only keeps it for them.
-- Safe to run more than once. Creates only; never drops or deletes data.
-- Server-only tables (RLS on, no policies): the app checks team roles.

create table if not exists public.org_contacts (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.orgs(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  company text check (company is null or char_length(company) <= 120),
  kind text not null default 'other' check (kind in ('artist', 'venue', 'promoter', 'label', 'agent', 'manager', 'press', 'brand', 'supplier', 'other')),
  status text not null default 'lead' check (status in ('lead', 'talking', 'working', 'past')),
  email text check (email is null or (char_length(email) <= 200 and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$')),
  phone text check (phone is null or char_length(phone) <= 40),
  city text check (city is null or char_length(city) <= 80),
  website text check (website is null or (char_length(website) <= 300 and website ~ '^https?://')),
  grid_user_id uuid references auth.users(id) on delete set null,
  tags text[] not null default '{}' check (cardinality(tags) <= 10),
  notes text check (notes is null or char_length(notes) <= 4000),
  owner_id uuid references auth.users(id) on delete set null,       -- team member looking after this contact
  last_contacted_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists org_contacts_org_idx on public.org_contacts (org_id, name);
alter table public.org_contacts enable row level security;

-- Calls, emails, meetings and notes with a contact.
create table if not exists public.org_contact_log (
  id bigint generated always as identity primary key,
  org_id uuid not null references public.orgs(id) on delete cascade,
  contact_id uuid not null references public.org_contacts(id) on delete cascade,
  author_id uuid references auth.users(id) on delete set null,
  kind text not null default 'note' check (kind in ('note', 'call', 'email', 'meeting')),
  body text not null check (char_length(body) between 1 and 4000),
  created_at timestamptz not null default now()
);
create index if not exists org_contact_log_contact_idx on public.org_contact_log (contact_id, id desc);
alter table public.org_contact_log enable row level security;

create table if not exists public.org_tasks (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.orgs(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  details text check (details is null or char_length(details) <= 4000),
  status text not null default 'todo' check (status in ('todo', 'doing', 'done')),
  priority text not null default 'normal' check (priority in ('low', 'normal', 'high')),
  due_date date,
  assignee_id uuid references auth.users(id) on delete set null,
  contact_id uuid references public.org_contacts(id) on delete set null,
  created_by uuid references auth.users(id) on delete set null,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists org_tasks_org_idx on public.org_tasks (org_id, status, due_date);
create index if not exists org_tasks_assignee_idx on public.org_tasks (assignee_id, status) where assignee_id is not null;
alter table public.org_tasks enable row level security;
