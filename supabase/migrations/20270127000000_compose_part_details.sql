-- ============================================================
-- GRID Compose Room: tempo, beats per bar, key, genre and role on each part.
-- Add-only and safe to run more than once: adds empty columns,
-- changes no existing data and never deletes anything.
-- ============================================================
begin;

alter table public.compose_parts add column if not exists bpm      smallint check (bpm is null or bpm between 30 and 300);
alter table public.compose_parts add column if not exists meter    smallint check (meter is null or meter between 2 and 12);
alter table public.compose_parts add column if not exists song_key text     check (song_key is null or char_length(song_key) <= 12);
alter table public.compose_parts add column if not exists genre    text     check (genre is null or char_length(genre) <= 40);
alter table public.compose_parts add column if not exists role     text     check (role is null or char_length(role) <= 30);

commit;
