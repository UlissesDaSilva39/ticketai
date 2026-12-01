-- GRID Surveys: a short survey shown as a small card on GRID pages, with results in Admin.
-- Safe to run more than once. No existing data is changed.
begin;

create table if not exists public.surveys (
  id          uuid primary key default gen_random_uuid(),
  slug        text not null unique check (slug ~ '^[a-z0-9-]{3,60}$'),
  title       text not null check (char_length(title) between 3 and 120),
  intro       text not null default '',
  questions   jsonb not null,              -- [{ id, type: single|multi|scale|text, label, options?, required? }]
  audience    text[] not null default '{}', -- profile roles; empty = everyone
  active      boolean not null default false,
  reward_days integer not null default 0 check (reward_days between 0 and 90), -- free Pro days for finishing (0 = none)
  created_at  timestamptz not null default now()
);

create table if not exists public.survey_responses (
  id         uuid primary key default gen_random_uuid(),
  survey_id  uuid not null references public.surveys (id) on delete cascade,
  user_id    uuid references auth.users (id) on delete set null,
  answers    jsonb not null,
  page       text check (char_length(page) <= 200),
  role       text,
  created_at timestamptz not null default now()
);
create index if not exists survey_responses_survey_idx on public.survey_responses (survey_id, created_at desc);
-- One answer per member per survey (guests are limited in the browser and by rate limits).
create unique index if not exists survey_responses_one_per_user on public.survey_responses (survey_id, user_id) where user_id is not null;

-- Only GRID's server reads and writes these (RLS on, no public policies).
alter table public.surveys enable row level security;
alter table public.survey_responses enable row level security;
grant all on public.surveys, public.survey_responses to service_role;
revoke all on public.surveys, public.survey_responses from anon, authenticated;

-- The first survey (Admin can pause it or switch to another).
insert into public.surveys (slug, title, intro, questions, active) values (
  'shape-grid-2026',
  'Help us shape the future of music.',
  'Take two minutes to share your opinion and help make GRID better for artists, producers, promoters and music professionals.',
  '[
    {"id":"use","type":"single","label":"What do you mostly use GRID for?","required":true,
     "options":["Getting booked for gigs","Finding collaborators","Selling music, beats or services","Finding events to go to","Promoting my events","Growing my industry network"]},
    {"id":"nps","type":"scale","label":"How likely are you to recommend GRID to a friend in music?","min":0,"max":10,"minLabel":"Not likely","maxLabel":"Very likely","required":true},
    {"id":"next","type":"multi","label":"What should we build next? Pick up to 3.","max":3,
     "options":["Booking calendar and contracts","Royalty statements and income reports","Music recommendations made for me","Team accounts for labels, venues and agencies","GRID DJ app","Better ways to find events"]},
    {"id":"better","type":"text","label":"Anything that would make GRID better for you?","placeholder":"Optional","maxLength":1000}
  ]'::jsonb,
  true
) on conflict (slug) do nothing;

commit;

select slug, active, jsonb_array_length(questions) as questions from public.surveys;
