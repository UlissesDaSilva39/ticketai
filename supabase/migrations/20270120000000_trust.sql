-- Trust promises and notifications (step 4).
-- Safe to run more than once. Creates new tables and one new column; never drops or deletes data.
-- All new tables are server-only: RLS on and no policies (the app reads them with the service key).

-- 1) Scheduled price and fee changes: 30 days' notice, old terms kept 12 months for existing members.
create table if not exists public.terms_changes (
  id uuid primary key default gen_random_uuid(),
  subject text not null check (subject in ('seller_fee_rate', 'gear_fee_rate', 'pro_price', 'premium_price')),
  plan text not null check (plan in ('free', 'pro', 'premium')),
  old_value numeric not null,
  new_value numeric not null,
  effective_at timestamptz not null,
  summary text not null default '',
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  cancelled_at timestamptz
);
create index if not exists terms_changes_effective_idx on public.terms_changes (effective_at);
alter table public.terms_changes enable row level security;

-- 2) Notification settings: in-app and email switches per category, plus the email backup.
create table if not exists public.notification_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  prefs jsonb not null default '{}'::jsonb,
  email_backup boolean not null default true,
  last_backup_at timestamptz,
  updated_at timestamptz not null default now()
);
alter table public.notification_settings enable row level security;

-- 3) Renewal and trial reminders already sent (one per billing period).
create table if not exists public.renewal_reminders (
  user_id uuid not null references auth.users(id) on delete cascade,
  period_end timestamptz not null,
  kind text not null check (kind in ('renewal', 'trial')),
  sent_at timestamptz not null default now(),
  primary key (user_id, period_end, kind)
);
alter table public.renewal_reminders enable row level security;

-- 4) Email backup / notice emails: remember which notifications were already emailed.
alter table public.notifications add column if not exists emailed_at timestamptz;
create index if not exists notifications_unemailed_idx on public.notifications (created_at) where read_at is null and emailed_at is null;
