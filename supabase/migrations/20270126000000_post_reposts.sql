-- ============================================================
-- GRID: Reposts (share a post you like with your followers).
-- Add-only and safe to run more than once: creates one new table,
-- changes nothing that exists and never deletes data.
-- The app reads and writes it with the server key (RLS on, no policies),
-- so nobody can read or change it directly from the browser.
-- ============================================================
begin;

create table if not exists public.post_reposts (
  id         uuid primary key default gen_random_uuid(),
  post_id    uuid not null references public.posts(id) on delete cascade,
  user_id    uuid not null references auth.users(id) on delete cascade,
  comment    text check (comment is null or char_length(comment) <= 500),
  created_at timestamptz not null default now(),
  unique (post_id, user_id)
);
create index if not exists idx_post_reposts_user on public.post_reposts (user_id, created_at desc);
create index if not exists idx_post_reposts_post on public.post_reposts (post_id);

alter table public.post_reposts enable row level security;

commit;
