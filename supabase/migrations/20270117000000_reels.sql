-- GRID Reels: view counts.
--  * A view is counted once per person (or per browser, for visitors who aren't logged in) per reel per day,
--    so refreshing or scrolling back doesn't inflate the number.
--  * Reels themselves are ordinary posts with a video, so no other table changes are needed.
-- Only adds a table; nothing is dropped or deleted. Safe to run more than once.

create table if not exists public.reel_views (
  id          uuid primary key default gen_random_uuid(),
  post_id     uuid not null references public.posts (id) on delete cascade,
  viewer_key  text not null check (char_length(viewer_key) between 8 and 80),
  day         date not null default current_date,
  created_at  timestamptz not null default now(),
  unique (post_id, viewer_key, day)
);
create index if not exists reel_views_post_idx on public.reel_views (post_id);

-- Only GRID's server reads and writes this table (no direct access from browsers).
alter table public.reel_views enable row level security;
