-- Phase 1.5: where a visible screen appears — the main menu or the "المزيد" panel.
-- Hidden stays the existing visible switch; placement only matters when the screen is visible.

alter table public.role_screens
  add column placement text not null default 'main' check (placement in ('main', 'more'));

-- null = follow the role
alter table public.user_screens
  add column placement text check (placement in ('main', 'more'));

-- Role defaults --------------------------------------------------------------------------
-- Admin: management screens + الزبائن in the main menu, all operational screens in المزيد.
update public.role_screens rs set placement = 'more'
  from public.roles r
 where r.id = rs.role_id and r.key = 'admin'
   and rs.screen_key not in ('admin.dashboard', 'admin.users', 'admin.roles', 'admin.settings', 'admin.audit',
                             'admin.history')
   and rs.screen_key not like 'customers.%';

-- Managers: their main work in the menu, the rest in المزيد. Employees stay all-main.
with more(role_key, screens) as (values
  ('mgr_maintenance', array['tasks.notifications', 'tasks.team', 'custody.mine', 'reports.new',
                            'evaluations.mine', 'evaluations.team']),
  ('mgr_projects',    array['tasks.notifications', 'tasks.team', 'custody.mine', 'reports.new',
                            'evaluations.mine', 'evaluations.team']),
  ('mgr_warehouse',   array['tasks.notifications', 'tasks.team', 'projects.items', 'projects.tools', 'reports.new',
                            'evaluations.mine', 'evaluations.team']),
  ('mgr_design',      array['tasks.notifications', 'tasks.team', 'custody.mine', 'custody.apartments', 'reports.new',
                            'evaluations.mine', 'evaluations.team'])
)
update public.role_screens rs set placement = 'more'
  from more m join public.roles r on r.key = m.role_key
 where rs.role_id = r.id and rs.screen_key = any (m.screens);

-- get_me: same shape as before, plus placement ------------------------------------------
create or replace function public.get_me() returns jsonb
language sql stable security definer set search_path = public, auth as $$
  select case when u.id is null then null else jsonb_build_object(
    'id', u.id,
    'username', u.username,
    'full_name', u.full_name,
    'phone', u.phone,
    'is_active', u.is_active,
    'role_id', r.id,
    'role_key', r.key,
    'role_name', r.name_ar,
    'kind', r.kind,
    'department', (select d.name from public.departments d where d.id = u.department_id),
    'manager_name', (select m.full_name from public.reporting_lines rl join public.users m on m.id = rl.manager_id
                      where rl.user_id = u.id),
    'session_ok', exists (select 1 from auth.sessions s
                           where s.id = nullif(auth.jwt() ->> 'session_id', '')::uuid and s.user_id = u.id),
    'role_screens', coalesce((select jsonb_object_agg(rs.screen_key, rs.visible) from public.role_screens rs
                               where rs.role_id = r.id), '{}'::jsonb),
    'role_placement', coalesce((select jsonb_object_agg(rs.screen_key, rs.placement) from public.role_screens rs
                                 where rs.role_id = r.id), '{}'::jsonb),
    'user_screens', coalesce((select jsonb_agg(jsonb_build_object('key', us.screen_key, 'visible', us.visible,
                                                                  'sort', us.sort_order, 'placement', us.placement))
                                from public.user_screens us where us.user_id = u.id), '[]'::jsonb),
    'role_perms', coalesce((select jsonb_agg(rp.permission_key) from public.role_permissions rp
                             where rp.role_id = r.id), '[]'::jsonb),
    'user_perms', coalesce((select jsonb_object_agg(o.permission_key, o.granted)
                             from public.user_permission_overrides o where o.user_id = u.id), '{}'::jsonb)
  ) end
  from (select auth.uid() as uid) me
  left join public.users u on u.id = me.uid
  left join public.roles r on r.id = u.role_id
$$;

-- Live dashboard: every change writes an audit row, so admins watch this one table.
-- Realtime respects RLS (audit_log is admin-only to read).
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables
                      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'audit_log') then
    alter publication supabase_realtime add table public.audit_log;
  end if;
end $$;

update public.app_meta set value = '1.5', updated_at = now() where key = 'schema_phase';
