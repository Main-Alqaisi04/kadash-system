-- R1B (60): ONE cheap call for the red counters on the bottom bar and the bell: my unread notifications and my open tasks per type.
-- Read as the signed-in user (RLS), no polling: the layout reads it on load and again after a new notification arrives.
create or replace function public.nav_counts() returns jsonb
language sql stable set search_path = public as $$
  select jsonb_build_object(
    'unread', (select count(*) from public.notifications n where n.user_id = auth.uid() and n.read_at is null),
    'tasks', (select count(*) from public.tasks t where t.assignee_id = auth.uid() and t.status = 'open'),
    'receive', (select count(*) from public.tasks t where t.assignee_id = auth.uid() and t.status = 'open' and t.type = 'receive'),
    'approval', (select count(*) from public.tasks t where t.assignee_id = auth.uid() and t.status = 'open' and t.type = 'approval'));
$$;
revoke execute on function public.nav_counts() from public, anon;
grant execute on function public.nav_counts() to authenticated, service_role;
