-- GRID Groups: real communities (public or private) with posts, replies,
-- members, join requests and moderation. All reads and writes go through
-- GRID's server, so RLS is on with no public policies (private groups stay private).
begin;

create table if not exists public.grid_groups (
  id           uuid primary key default gen_random_uuid(),
  slug         text not null unique check (slug ~ '^[a-z0-9-]{3,80}$'),
  name         text not null check (char_length(name) between 3 and 80),
  description  text not null default '' check (char_length(description) <= 500),
  rules        text not null default '' check (char_length(rules) <= 2000),
  category     text not null check (category in ('producers', 'artists', 'vocalists', 'djs', 'musicians', 'engineers', 'industry', 'local')),
  city         text check (char_length(city) <= 60),
  visibility   text not null default 'public' check (visibility in ('public', 'private')),
  owner_id     uuid references auth.users (id) on delete set null,
  official     boolean not null default false,
  member_count integer not null default 0,
  post_count   integer not null default 0,
  last_post_at timestamptz,
  created_at   timestamptz not null default now()
);
create index if not exists grid_groups_rank_idx on public.grid_groups (member_count desc, created_at desc);
create index if not exists grid_groups_owner_idx on public.grid_groups (owner_id);

create table if not exists public.grid_group_members (
  group_id   uuid not null references public.grid_groups (id) on delete cascade,
  user_id    uuid not null references auth.users (id) on delete cascade,
  role       text not null default 'member' check (role in ('owner', 'admin', 'member')),
  status     text not null default 'active' check (status in ('active', 'pending', 'banned')),
  created_at timestamptz not null default now(),
  primary key (group_id, user_id)
);
create index if not exists grid_group_members_user_idx on public.grid_group_members (user_id, status);
create index if not exists grid_group_members_group_idx on public.grid_group_members (group_id, status, created_at desc);

create table if not exists public.grid_group_posts (
  id          uuid primary key default gen_random_uuid(),
  group_id    uuid not null references public.grid_groups (id) on delete cascade,
  author_id   uuid not null references auth.users (id) on delete cascade,
  kind        text not null default 'discussion' check (kind in ('discussion', 'collab', 'feedback', 'gig')),
  body        text not null check (char_length(body) between 2 and 3000),
  link_url    text check (char_length(link_url) <= 500),
  pinned      boolean not null default false,
  reply_count integer not null default 0,
  created_at  timestamptz not null default now()
);
create index if not exists grid_group_posts_feed_idx on public.grid_group_posts (group_id, pinned desc, created_at desc);

create table if not exists public.grid_group_replies (
  id         uuid primary key default gen_random_uuid(),
  post_id    uuid not null references public.grid_group_posts (id) on delete cascade,
  group_id   uuid not null references public.grid_groups (id) on delete cascade,
  author_id  uuid not null references auth.users (id) on delete cascade,
  body       text not null check (char_length(body) between 1 and 1500),
  created_at timestamptz not null default now()
);
create index if not exists grid_group_replies_post_idx on public.grid_group_replies (post_id, created_at);

alter table public.grid_groups enable row level security;
alter table public.grid_group_members enable row level security;
alter table public.grid_group_posts enable row level security;
alter table public.grid_group_replies enable row level security;

-- Groups can be boosted like posts, listings, live streams, profiles and services.
do $$
begin
  if to_regclass('public.boosts') is not null then
    alter table public.boosts drop constraint if exists boosts_kind_check;
    alter table public.boosts add constraint boosts_kind_check check (kind in ('post', 'listing', 'live', 'profile', 'service', 'group'));
  end if;
end $$;

-- Starter communities run by GRID (real counts start at 0).
insert into public.grid_groups (slug, name, description, rules, category, city, visibility, official) values
  ('london-producers', 'London Producers', 'Producers in and around London: share works in progress, find studio time, team up on tracks.', 'Be kind. Give feedback before asking for it. No spam or follow-for-follow.', 'producers', 'London', 'public', true),
  ('vocalists-wanted', 'Vocalists Wanted', 'Producers looking for singers and toplines, and vocalists looking for beats. Post what you need and what you offer.', 'Say what you need, the style, and the budget (or if it is a split). No spam.', 'vocalists', null, 'public', true),
  ('djs-and-promoters', 'DJs & Promoters', 'DJs looking for gigs and promoters looking for line-ups. Share mixes, nights and open slots.', 'Gig posts must include date, city and fee (or "unpaid"). Be professional.', 'djs', null, 'public', true),
  ('session-musicians-uk', 'Session Musicians UK', 'Guitarists, drummers, keys, strings and more. Find session work and players for your record.', 'Respect rates. Be clear about remote or in-person work.', 'musicians', null, 'public', true),
  ('mixing-and-mastering', 'Mixing & Mastering', 'Engineers and producers talking mixing, mastering, gear and getting a better sound.', 'Feedback threads: include a link and what you want feedback on.', 'engineers', null, 'public', true),
  ('music-business', 'Music Business', 'Labels, managers, A&R and independent artists: releases, contracts, marketing and getting paid.', 'No legal advice given as fact. Be respectful.', 'industry', null, 'public', true)
on conflict (slug) do nothing;

commit;

select relname as table_name, relrowsecurity as rls
from pg_class
where relnamespace = 'public'::regnamespace
  and relname in ('grid_groups', 'grid_group_members', 'grid_group_posts', 'grid_group_replies');
