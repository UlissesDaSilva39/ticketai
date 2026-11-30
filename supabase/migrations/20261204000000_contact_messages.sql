-- Contact form messages sent to GRID. Only the server (service key) reads or
-- writes them: no one can read messages through the public API.
-- Safe to run more than once. Existing data is not changed.
begin;

create table if not exists public.contact_messages (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(name) between 2 and 100),
  email       text not null check (char_length(email) between 5 and 254),
  topic       text not null check (topic in ('general', 'account', 'payments', 'licensing', 'advertising', 'press', 'safety', 'legal')),
  message     text not null check (char_length(message) between 10 and 5000),
  user_id     uuid references auth.users (id) on delete set null,
  ip_hash     text,
  status      text not null default 'new' check (status in ('new', 'replied', 'closed')),
  created_at  timestamptz not null default now()
);
create index if not exists contact_messages_status_idx on public.contact_messages (status, created_at desc);

alter table public.contact_messages enable row level security;
-- No policies on purpose: anon and logged-in users can't read or write directly.

commit;

-- Quick check: one row, rls = true
select relname as table_name, relrowsecurity as rls
from pg_class
where relnamespace = 'public'::regnamespace and relname in ('contact_messages');
