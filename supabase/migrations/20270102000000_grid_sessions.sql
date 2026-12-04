-- ============================================================
-- GRID Sessions: professional live sessions on top of GRID LIVE.
--   * live_streams.format   : studio / masterclass / qa / anr / panel (empty = a normal live)
--   * live_streams.qa_enabled
--   * live_questions        : questions for the host, voted up by viewers
--   * live_question_votes   : one vote per person per question
--   * live_rsvps            : "Remind me" for a session
--   * posts.live_id         : a feed post that shows a session card
--
-- Only ADDS things. Nothing is dropped or deleted. Safe to run more than once.
-- ============================================================
begin;

-- 1. Session details on the existing live rooms
alter table public.live_streams add column if not exists format text;
alter table public.live_streams add column if not exists qa_enabled boolean not null default true;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'live_streams_format_check') then
    alter table public.live_streams add constraint live_streams_format_check
      check (format is null or format in ('studio', 'masterclass', 'qa', 'anr', 'panel'));
  end if;
end $$;
create index if not exists live_streams_format_idx on public.live_streams (format, status, scheduled_for) where format is not null;

-- 2. Q&A
create table if not exists public.live_questions (
  id           uuid primary key default gen_random_uuid(),
  stream_id    uuid not null references public.live_streams (id) on delete cascade,
  user_id      uuid references auth.users (id) on delete set null,
  body         text not null check (char_length(body) between 3 and 280),
  votes        integer not null default 0 check (votes >= 0),
  answered_at  timestamptz,
  hidden       boolean not null default false,
  created_at   timestamptz not null default now()
);
create index if not exists live_questions_stream_idx on public.live_questions (stream_id, votes desc, created_at);

create table if not exists public.live_question_votes (
  question_id  uuid not null references public.live_questions (id) on delete cascade,
  user_id      uuid not null references auth.users (id) on delete cascade,
  created_at   timestamptz not null default now(),
  primary key (question_id, user_id)
);

-- 3. RSVPs ("Remind me")
create table if not exists public.live_rsvps (
  stream_id    uuid not null references public.live_streams (id) on delete cascade,
  user_id      uuid not null references auth.users (id) on delete cascade,
  created_at   timestamptz not null default now(),
  primary key (stream_id, user_id)
);
create index if not exists live_rsvps_user_idx on public.live_rsvps (user_id, created_at desc);

-- 4. Feed posts that announce a session
alter table public.posts add column if not exists live_id uuid references public.live_streams (id) on delete set null;
create index if not exists posts_live_idx on public.posts (live_id) where live_id is not null;

-- 5. Security. Visible questions are public (like the room's chat). Votes and
--    RSVPs are private to the person. All writes go through GRID's server.
alter table public.live_questions      enable row level security;
alter table public.live_question_votes enable row level security;
alter table public.live_rsvps          enable row level security;

drop policy if exists "live questions public" on public.live_questions;
create policy "live questions public" on public.live_questions for select using (hidden = false);
drop policy if exists "live question votes own" on public.live_question_votes;
create policy "live question votes own" on public.live_question_votes for select to authenticated using (user_id = auth.uid());
drop policy if exists "live rsvps own" on public.live_rsvps;
create policy "live rsvps own" on public.live_rsvps for select to authenticated using (user_id = auth.uid());

commit;

-- Check: should list the 3 new tables with rls = true
select relname as table_name, relrowsecurity as rls
from pg_class where relnamespace = 'public'::regnamespace
  and relname in ('live_questions', 'live_question_votes', 'live_rsvps')
order by 1;
