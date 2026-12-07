-- Promote your music: reviewers (curators, A&Rs, radio, press) set their own price,
-- say what kind of reviewer they are and their reach, and can be verified by GRID.
-- Artists can pitch to several reviewers in one checkout (a "pitch batch").
-- Adds columns and one new table; nothing is dropped or deleted. Safe to run more than once.
alter table public.reviewers add column if not exists kind text not null default 'curator';
alter table public.reviewers add column if not exists reach integer;
alter table public.reviewers add column if not exists link_url text;
alter table public.reviewers add column if not exists price_pence integer not null default 199;
alter table public.reviewers add column if not exists verified boolean not null default false;
alter table public.reviewers add column if not exists verify_requested_at timestamptz;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'reviewers_kind_check') then
    alter table public.reviewers add constraint reviewers_kind_check check (kind in ('curator', 'a_and_r', 'radio', 'press', 'promoter', 'other'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'reviewers_price_check') then
    alter table public.reviewers add constraint reviewers_price_check check (price_pence between 199 and 5000);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'reviewers_reach_check') then
    alter table public.reviewers add constraint reviewers_reach_check check (reach is null or reach between 0 and 100000000);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'reviewers_link_check') then
    alter table public.reviewers add constraint reviewers_link_check check (link_url is null or (char_length(link_url) <= 300 and link_url ~ '^https://'));
  end if;
end $$;

create table if not exists public.pitch_batches (
  id                 uuid primary key default gen_random_uuid(),
  sender_id          uuid not null references auth.users (id) on delete cascade,
  item_count         integer not null check (item_count between 1 and 20),
  list_pence         integer not null check (list_pence > 0),
  total_pence        integer not null check (total_pence > 0),
  discount_note      text check (discount_note is null or char_length(discount_note) <= 120),
  status             text not null default 'pending' check (status in ('pending', 'paid', 'cancelled')),
  stripe_session_id  text unique,
  created_at         timestamptz not null default now(),
  paid_at            timestamptz
);
create index if not exists pitch_batches_sender_idx on public.pitch_batches (sender_id, created_at desc);
alter table public.pitch_batches enable row level security;

alter table public.submissions add column if not exists batch_id uuid references public.pitch_batches (id) on delete set null;
create index if not exists submissions_batch_idx on public.submissions (batch_id);
