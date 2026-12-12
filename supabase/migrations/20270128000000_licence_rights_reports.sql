-- ============================================================
-- GRID Licensing: "Report a rights problem" on licensed tracks.
-- Lets the existing reports table accept licensed tracks and three
-- rights reasons. Safe to run more than once. No data is changed or
-- deleted: both checks are only widened (every old value still allowed).
-- ============================================================
begin;

alter table public.content_reports drop constraint if exists content_reports_target_type_check;
alter table public.content_reports add constraint content_reports_target_type_check
  check (target_type in ('post', 'comment', 'profile', 'listing', 'gear', 'event', 'message', 'review', 'licence'));

alter table public.content_reports drop constraint if exists content_reports_reason_check;
alter table public.content_reports add constraint content_reports_reason_check
  check (reason in ('spam', 'scam', 'harassment', 'hate', 'nudity', 'violence', 'copyright', 'impersonation', 'counterfeit', 'other',
                    'rights_owner', 'rights_sample', 'rights_exclusive'));

commit;
