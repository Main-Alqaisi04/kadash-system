alter table public.roles add column if not exists nav_mode text not null default 'bottom' check (nav_mode in ('bottom', 'side', 'none'));

-- R1 fixes (item 60): the admin chooses the navigation per role (bottom bar, side menu, or none); get_me returns it.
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
    'role_order', coalesce((select jsonb_object_agg(rs.screen_key, rs.sort_order) from public.role_screens rs
                                 where rs.role_id = r.id and rs.sort_order is not null), '{}'::jsonb),
    'prefs', (select to_jsonb(p) from public.user_prefs p where p.user_id = u.id),
    'labels', coalesce((select st.value from public.settings st where st.key = 'labels'), '{}'::jsonb),
    'dash_default', coalesce((select st.value -> r.key from public.settings st where st.key = 'dashboard_defaults'),
                                 (select st.value -> '*' from public.settings st where st.key = 'dashboard_defaults'), '{}'::jsonb),
    'nav_mode', r.nav_mode,
    'is_keeper', exists (select 1 from public.warehouses w where w.keeper_id = u.id),
    'role_perms', coalesce((select jsonb_agg(rp.permission_key) from public.role_permissions rp
                             where rp.role_id = r.id), '[]'::jsonb),
    'user_perms', coalesce((select jsonb_object_agg(o.permission_key, o.granted)
                             from public.user_permission_overrides o where o.user_id = u.id), '{}'::jsonb)
  ) end
  from (select auth.uid() as uid) me
  left join public.users u on u.id = me.uid
  left join public.roles r on r.id = u.role_id
$$;
