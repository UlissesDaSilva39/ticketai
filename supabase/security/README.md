# Database security scripts (run by hand, in this order)

These are **not** in `supabase/migrations` on purpose: GRID's core tables (profiles,
tracks, messages, conversations) were created in the Supabase dashboard, so their
exact columns and existing rules must be checked on the live database first.

1. **`01_rls_audit.sql`** — read-only. Lists every table, whether Row Level Security
   is on, its policies, and whether logged-out visitors can read or write it. Save the result.
2. **`02_rls_hardening.sql`** — safe to re-run. Adds owner-only rules for profiles,
   tracks, conversations and messages **only where a table has no rule yet**, turns
   RLS on, and blocks logged-out visitors from writing. Never drops policies or data.
3. Run the audit again and compare. Then test: edit profile, upload a track, send and
   read a message, open someone else's profile.

The automated check `tests/security/rls-sql.test.ts` makes sure the hardening
script stays safe (no DROP, no DELETE, every table guarded).
