-- Security event log: blocked cross-site requests, rate-limit hits, refused
-- admin access, unauthorised job calls and account deletions. Only event names,
-- ids and the network address are stored; never request bodies or attack payloads.
-- New table only. Safe to run more than once. Server-only access (RLS on, no policies).
create table if not exists public.security_events (
  id          bigint generated always as identity primary key,
  event       text not null check (char_length(event) between 3 and 60),
  user_id     uuid references auth.users (id) on delete set null,
  ip          text check (ip is null or char_length(ip) <= 64),
  path        text check (path is null or char_length(path) <= 200),
  detail      text check (detail is null or char_length(detail) <= 300),
  created_at  timestamptz not null default now()
);
create index if not exists security_events_created_idx on public.security_events (created_at desc);
create index if not exists security_events_event_idx on public.security_events (event, created_at desc);
alter table public.security_events enable row level security;
