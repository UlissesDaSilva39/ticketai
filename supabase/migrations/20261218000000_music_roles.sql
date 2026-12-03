-- Several roles per person (artist + producer + songwriter...), shown as badges
-- on the profile. The existing "role" column is unchanged: it stays the main
-- role and still controls permissions (e.g. admin). This list is display-only
-- and can't contain "admin".
-- Safe to run more than once. Adds one column; no existing data is changed.

alter table public.profiles
  add column if not exists music_roles text[] not null default '{}';

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'profiles_music_roles_allowed') then
    alter table public.profiles add constraint profiles_music_roles_allowed check (
      cardinality(music_roles) <= 6 and music_roles <@ array[
        'artist', 'producer', 'dj', 'songwriter', 'vocalist', 'musician', 'composer', 'engineer',
        'manager', 'promoter', 'a_and_r', 'label', 'venue', 'booking_agent', 'publicist',
        'photographer', 'videographer', 'educator'
      ]::text[]
    );
  end if;
end $$;

-- Public profile information, like headline and open_to.
grant select (music_roles) on public.profiles to anon;
