-- GRID database security check (READ-ONLY: changes nothing).
-- Paste into Supabase -> SQL Editor -> Run. Each row is a table in the public schema.
--
-- What "good" looks like:
--   rls_on = true for EVERY table
--   anon_can_write = false for every table (logged-out visitors can never write)
--   tables with rls_on = true and policies = 0 are only reachable by GRID's server (fine
--   for server-only tables like grid_groups; a problem if the browser reads them directly)
select
  c.relname                                                     as table_name,
  c.relrowsecurity                                              as rls_on,
  c.relforcerowsecurity                                         as rls_forced,
  coalesce(p.policies, 0)                                       as policies,
  coalesce(p.commands, '')                                      as policy_commands,
  has_table_privilege('anon', c.oid, 'SELECT')                  as anon_can_read,
  (has_table_privilege('anon', c.oid, 'INSERT') or has_table_privilege('anon', c.oid, 'UPDATE')
     or has_table_privilege('anon', c.oid, 'DELETE'))           as anon_can_write,
  case
    when not c.relrowsecurity and has_table_privilege('anon', c.oid, 'SELECT') then 'DANGER: anyone with the public key can read every row'
    when not c.relrowsecurity then 'WARNING: RLS off (logged-in users may read/write every row)'
    when coalesce(p.policies, 0) = 0 then 'ok: server-only (no browser access)'
    else 'ok'
  end                                                           as verdict
from pg_class c
left join (
  select tablename, count(*) as policies, string_agg(distinct cmd, ', ') as commands
  from pg_policies where schemaname = 'public' group by tablename
) p on p.tablename = c.relname
where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p')
order by c.relrowsecurity, c.relname;

-- Every policy, so you can see exactly who may do what:
-- select tablename, policyname, cmd, roles, qual as using_rule, with_check
-- from pg_policies where schemaname = 'public' order by tablename, cmd;
