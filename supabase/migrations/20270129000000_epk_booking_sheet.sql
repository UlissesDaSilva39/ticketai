-- EPK booking one-sheet: venues played, booking contact, travel area and an
-- "available for bookings" switch on the artist's press kit.
-- Safe to run more than once; adds columns only, never drops or deletes.
alter table public.epk_press add column if not exists venues jsonb not null default '[]'::jsonb;
alter table public.epk_press add column if not exists booking_contact text;
alter table public.epk_press add column if not exists travels text;
alter table public.epk_press add column if not exists available boolean not null default true;
