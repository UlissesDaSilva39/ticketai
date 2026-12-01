-- GRID Groups: make sure GRID's server (service_role) can read and write the
-- Groups tables. Some Supabase projects don't grant this automatically for new
-- tables. Members still can't touch these tables directly (RLS on, no policies).
grant usage on schema public to service_role;
grant all on table public.grid_groups, public.grid_group_members, public.grid_group_posts, public.grid_group_replies to service_role;

select table_name, string_agg(privilege_type, ', ' order by privilege_type) as service_role_can
from information_schema.role_table_grants
where table_schema = 'public' and grantee = 'service_role'
  and table_name in ('grid_groups', 'grid_group_members', 'grid_group_posts', 'grid_group_replies')
group by table_name
order by table_name;
