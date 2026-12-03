-- GRID Link: a member's public link-in-bio page (/@username), its links,
-- visit and click counts, and the fans who join its email list.
-- Safe to run more than once; creates only, never drops.
-- Server-only tables (service role): RLS on, no policies. The app checks
-- ownership in its API routes.

create table if not exists public.link_pages (
  user_id uuid primary key references auth.users(id) on delete cascade,
  enabled boolean not null default true,
  headline text check (headline is null or char_length(headline) <= 120),
  featured_url text check (featured_url is null or char_length(featured_url) <= 500),
  featured_title text check (featured_title is null or char_length(featured_title) <= 80),
  show_events boolean not null default true,
  show_products boolean not null default true,
  ai_enabled boolean not null default true,
  ai_notes text check (ai_notes is null or char_length(ai_notes) <= 2000),
  collect_emails boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.link_pages enable row level security;

create table if not exists public.link_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 80),
  url text not null check (char_length(url) between 8 and 500),
  position integer not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create index if not exists link_items_user_idx on public.link_items (user_id, position);
alter table public.link_items enable row level security;

-- One row per visit or click. visitor_hash is a daily one-way hash (no IPs stored).
create table if not exists public.link_events (
  id bigint generated always as identity primary key,
  page_user_id uuid not null references auth.users(id) on delete cascade,
  type text not null check (type in ('view', 'click')),
  target text,                -- link item id, or "event:<id>", "product:<id>", "platform:<name>"
  label text,                 -- what was clicked, for reports
  referrer text,              -- host only, e.g. instagram.com
  visitor_hash text,
  created_at timestamptz not null default now()
);
create index if not exists link_events_page_idx on public.link_events (page_user_id, created_at desc);
alter table public.link_events enable row level security;

create table if not exists public.link_subscribers (
  id uuid primary key default gen_random_uuid(),
  page_user_id uuid not null references auth.users(id) on delete cascade,
  email text not null,
  created_at timestamptz not null default now(),
  unique (page_user_id, email)
);
alter table public.link_subscribers enable row level security;
