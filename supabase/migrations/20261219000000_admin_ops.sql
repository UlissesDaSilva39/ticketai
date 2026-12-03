-- Admin operations: members can report content, admins review a queue, and
-- every admin action is written to a permanent audit log.
-- Safe to run more than once. Creates only; never drops or deletes data.
-- Server-only tables (RLS on, no policies): the app checks who can do what.

create table if not exists public.content_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references auth.users(id) on delete cascade,
  target_type text not null check (target_type in ('post', 'comment', 'profile', 'listing', 'gear', 'event', 'message')),
  target_id text not null check (char_length(target_id) between 1 and 80),
  target_owner_id uuid references auth.users(id) on delete set null,
  reason text not null check (reason in ('spam', 'scam', 'harassment', 'hate', 'nudity', 'violence', 'copyright', 'impersonation', 'counterfeit', 'other')),
  details text check (details is null or char_length(details) <= 1000),
  status text not null default 'open' check (status in ('open', 'actioned', 'dismissed')),
  resolution text check (resolution is null or char_length(resolution) <= 1000),
  handled_by uuid references auth.users(id) on delete set null,
  handled_at timestamptz,
  created_at timestamptz not null default now()
);
-- One open report per person per item.
create unique index if not exists content_reports_one_open_idx on public.content_reports (reporter_id, target_type, target_id) where status = 'open';
create index if not exists content_reports_queue_idx on public.content_reports (status, created_at desc);
create index if not exists content_reports_target_idx on public.content_reports (target_type, target_id);
alter table public.content_reports enable row level security;

create table if not exists public.admin_audit_log (
  id bigint generated always as identity primary key,
  admin_id uuid, -- no foreign key on purpose: the log must outlive deleted accounts
  action text not null check (char_length(action) <= 80),
  target_type text check (target_type is null or char_length(target_type) <= 40),
  target_id text check (target_id is null or char_length(target_id) <= 80),
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists admin_audit_log_time_idx on public.admin_audit_log (created_at desc);
create index if not exists admin_audit_log_admin_idx on public.admin_audit_log (admin_id, created_at desc);
alter table public.admin_audit_log enable row level security;

-- The audit log is append-only: nobody (not even the app) can edit or remove an entry.
create or replace function public.audit_log_is_append_only()
returns trigger language plpgsql as $$
begin
  raise exception 'The admin audit log is permanent: entries cannot be changed or deleted.';
end $$;
create or replace trigger admin_audit_log_no_update before update or delete on public.admin_audit_log
  for each row execute function public.audit_log_is_append_only();
