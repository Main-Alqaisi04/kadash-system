-- Round 2 (items 1, 5): a person can hold several roles. Permissions and menus are the union of the roles.
-- users.role_id stays as the "main role" (highest kind, then the role order), kept in sync by triggers, so
-- my_kind / is_admin / guard_last_admin / the audit log keep working unchanged. Additive: nothing is dropped.

create table public.user_roles (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.users(id) on delete cascade,
  role_id     uuid not null references public.roles(id),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  created_by  uuid default auth.uid(),
  unique (user_id, role_id)
);
create index user_roles_role_idx on public.user_roles (role_id);

insert into public.user_roles (user_id, role_id) select id, role_id from public.users;

-- the main role of a person: admin before manager before employee, then the role order
create or replace function public._main_role(p_user uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select r.id from public.user_roles ur join public.roles r on r.id = ur.role_id
   where ur.user_id = p_user
   order by case r.kind when 'admin' then 0 when 'manager' then 1 else 2 end, r.sort, r.name_ar
   limit 1
$$;

-- does the person hold any of these roles (by key)?
create or replace function public._has_role_key(p_user uuid, p_keys text[]) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles ur join public.roles r on r.id = ur.role_id
                  where ur.user_id = p_user and r.key = any (p_keys))
$$;

-- joined role names of a person (main role first)
create or replace function public._role_names(p_user uuid) returns text
language sql stable security definer set search_path = public as $$
  select string_agg(r.name_ar, '، ' order by case r.kind when 'admin' then 0 when 'manager' then 1 else 2 end, r.sort, r.name_ar)
    from public.user_roles ur join public.roles r on r.id = ur.role_id where ur.user_id = p_user
$$;

-- user_roles changed -> the main role follows
create or replace function public.sync_main_role() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_user uuid := coalesce(new.user_id, old.user_id); v_main uuid;
begin
  v_main := public._main_role(v_user);
  if v_main is not null then
    update public.users set role_id = v_main where id = v_user and role_id is distinct from v_main;
  end if;
  return null;
end $$;
create trigger user_roles_sync after insert or delete on public.user_roles
  for each row execute function public.sync_main_role();

-- users inserted / role_id written by older code -> user_roles follows (a direct write means one role)
create or replace function public.sync_user_roles() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    insert into public.user_roles (user_id, role_id) values (new.id, new.role_id) on conflict do nothing;
  elsif not exists (select 1 from public.user_roles where user_id = new.id and role_id = new.role_id) then
    delete from public.user_roles where user_id = new.id;
    insert into public.user_roles (user_id, role_id) values (new.id, new.role_id);
  end if;
  return null;
end $$;
create trigger users_sync_roles after insert or update of role_id on public.users
  for each row execute function public.sync_user_roles();

create trigger user_roles_updated_at before update on public.user_roles for each row execute function public.set_updated_at();
create trigger user_roles_audit after insert or update or delete on public.user_roles for each row execute function public.audit_row();

alter table public.user_roles enable row level security;
create policy user_roles_read on public.user_roles for select to authenticated
  using (user_id = auth.uid() or public.is_admin() or public.in_my_team(user_id));
create policy user_roles_admin_write on public.user_roles for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
grant select on public.user_roles to authenticated;
grant all on public.user_roles to service_role;

-- ---------------------------------------------------------------------------
-- Functions that looked at the one role now look at all of them
-- ---------------------------------------------------------------------------
create or replace function public.has_perm(p_key text) returns boolean
language sql stable security definer set search_path = public as $$
  select case
    when public.is_admin() then true
    else coalesce(
      (select o.granted from public.user_permission_overrides o
        where o.user_id = auth.uid() and o.permission_key = p_key),
      exists (select 1 from public.role_permissions rp join public.user_roles ur on ur.role_id = rp.role_id
                join public.users u on u.id = ur.user_id
               where u.id = auth.uid() and u.is_active and rp.permission_key = p_key)
    )
  end
$$;

create or replace function public.directory()
returns table (id uuid, full_name text, username text, role_key text, role_name text, role_kind text)
language sql stable security definer set search_path = public as $$
  select u.id, u.full_name, u.username, r.key, public._role_names(u.id), r.kind
    from public.users u join public.roles r on r.id = u.role_id
   where u.is_active and auth.uid() is not null
   order by u.full_name
$$;

create or replace function public.is_project_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_admin() or public.has_perm('custody.edit')
      or public._has_role_key(auth.uid(), array['engineer', 'site_supervisor', 'project_manager'])
$$;

create or replace function public.can_receive_for(p_kind text, p_ref uuid, p_project uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_admin() or public.has_perm('warehouse.edit')
    or (p_kind <> 'warehouse' and public._has_role_key(auth.uid(), array['driver', 'driver_secondary']))
    or case p_kind
    when 'warehouse' then true
    when 'user' then exists (
      select 1 from public.users u
       where u.id = p_ref and u.is_active and (
            public._has_role_key(u.id, array['driver', 'driver_secondary'])
         or public.in_my_team(p_ref)
         or exists (select 1 from public.user_projects a join public.user_projects b on b.project_id = a.project_id
                     where a.user_id = p_ref and b.user_id = auth.uid())))
    when 'party' then exists (select 1 from public.external_parties e
                               where e.id = p_ref and e.kind = 'contractor'
                                 and (e.project_id is null or e.project_id in (select public.my_project_ids())))
    when 'apartment' then p_project in (select public.my_project_ids())
    when 'floor' then p_project in (select public.my_project_ids())
    else false end
$$;

create or replace function public.allowed_receivers()
returns table (kind text, ref uuid, project_id uuid, label text, sub text)
language sql stable security definer set search_path = public as $$
  select * from (
    -- drivers: no project; everyone else once per project
    select 'user'::text, u.id, null::uuid, u.full_name, public._role_names(u.id)
      from public.users u
     where u.is_active and public._has_role_key(u.id, array['driver', 'driver_secondary']) and u.id <> auth.uid()
    union all
    select 'user', u.id, up.project_id, u.full_name, public._role_names(u.id) || ' · ' || p.name
      from public.users u
      join public.user_projects up on up.user_id = u.id join public.projects p on p.id = up.project_id
     where u.is_active and u.id <> auth.uid()
       and exists (select 1 from public.user_roles ur join public.roles r on r.id = ur.role_id
                    where ur.user_id = u.id and r.key not in ('driver', 'driver_secondary') and r.kind <> 'admin')
    union all
    select 'party', e.id, e.project_id, e.name, 'مقاول' || coalesce(' · ' || p.name, '')
      from public.external_parties e left join public.projects p on p.id = e.project_id
     where e.kind = 'contractor' and e.active
    union all
    select 'apartment', a.id, b.project_id, 'شقة ' || a.number::text, p.name || ' · ' || b.name
      from public.apartments a join public.floors f on f.id = a.floor_id
      join public.buildings b on b.id = f.building_id join public.projects p on p.id = b.project_id
    union all
    select 'warehouse', w.id, null::uuid, w.name, 'مستودع' from public.warehouses w
  ) x(kind, ref, project_id, label, sub)
  where public.can_receive_for(x.kind, x.ref, x.project_id)
$$;

create or replace function public.project_confirmers(p_project uuid) returns table (id uuid, full_name text, role_name text)
language sql stable security definer set search_path = public as $$
  select distinct u.id, u.full_name, public._role_names(u.id)
    from public.users u
   where u.is_active and (
        (public._has_role_key(u.id, array['engineer', 'site_supervisor', 'project_manager'])
         and exists (select 1 from public.user_projects up where up.user_id = u.id and up.project_id = p_project))
     or u.id = (select manager_id from public.projects where id = p_project))
$$;

create or replace function public._keepers() returns setof uuid
language sql stable security definer set search_path = public as $$
  select distinct u.id from public.users u
    join public.user_roles ur on ur.user_id = u.id
    join public.role_permissions rp on rp.role_id = ur.role_id
   where rp.permission_key = 'warehouse.edit' and u.is_active
$$;

create or replace function public._request_approvers(p_requester uuid) returns setof uuid
language plpgsql stable security definer set search_path = public as $$
declare v jsonb := coalesce((select value -> 'material_requests' from public.settings where key = 'approvals'), '{}'::jsonb);
begin
  if v ->> 'approver' = 'role' then
    return query select u.id from public.users u where u.is_active and public._has_role_key(u.id, array[v ->> 'role_key']);
  elsif v ->> 'approver' = 'manager' then
    return query select rl.manager_id from public.reporting_lines rl where rl.user_id = p_requester;
  end if;
  if not found then
    return query select u.id from public.users u join public.roles r on r.id = u.role_id where r.kind = 'admin' and u.is_active;
  end if;
end $$;

create or replace function public._maintenance_recipients() returns setof uuid
language sql stable security definer set search_path = public as $$
  select distinct u.id from public.users u join public.roles r on r.id = u.role_id
   where u.is_active and (r.kind = 'admin' or exists (
     select 1 from public.user_roles ur join public.role_permissions rp on rp.role_id = ur.role_id
      where ur.user_id = u.id and rp.permission_key = 'maintenance.edit'))
$$;

create or replace function public.staff_list(p_all boolean) returns table (id uuid, full_name text, role_name text)
language plpgsql stable security definer set search_path = public as $$
begin
  if not (public.is_admin() or public.has_perm('maintenance.edit')) then raise exception 'NOT_ALLOWED'; end if;
  return query select u.id, u.full_name, public._role_names(u.id) from public.users u
                where u.is_active
                  and (p_all or public._has_role_key(u.id, array['maintenance_tech'])
                       or exists (select 1 from public.user_roles ur join public.roles r on r.id = ur.role_id
                                   join public.role_screens rs on rs.role_id = r.id
                                   where ur.user_id = u.id and r.kind = 'employee' and rs.screen_key = 'maintenance.jobs' and rs.visible))
                order by u.full_name;
end $$;

create or replace function public._close_gate(p_op text, p_table text, p_id uuid, p_label text, p_payload jsonb)
returns boolean language plpgsql security definer set search_path = public as $$
declare v jsonb; v_ap uuid[]; v_id uuid; a uuid; v_late numeric;
begin
  if public.is_admin() or current_setting('app.close_ok', true) = '1' then return true; end if;
  v := coalesce((select value -> 'ops' -> p_op from public.settings where key = 'approvals'), '{}'::jsonb);
  if not coalesce((v ->> 'required')::boolean, false) then return true; end if;
  if exists (select 1 from public.close_approvals where ref_table = p_table and ref_id = p_id and status = 'pending') then
    raise exception 'APPROVAL_PENDING';
  end if;
  if v ->> 'approver' = 'role' then
    v_ap := array(select u.id from public.users u where u.is_active and public._has_role_key(u.id, array[v ->> 'role_key']));
  elsif v ->> 'approver' = 'manager' then
    v_ap := array(select rl.manager_id from public.reporting_lines rl where rl.user_id = auth.uid());
  end if;
  if coalesce(array_length(v_ap, 1), 0) = 0 then
    v_ap := array(select u.id from public.users u join public.roles r on r.id = u.role_id where r.kind = 'admin' and u.is_active);
  end if;
  insert into public.close_approvals (op, ref_table, ref_id, ref_label, payload, requested_by, approver_ids)
  values (p_op, p_table, p_id, p_label, p_payload, auth.uid(), v_ap) returning id into v_id;
  v_late := coalesce((select (value -> 'approval' ->> 'late')::numeric from public.settings where key = 'sla'), 48);
  foreach a in array v_ap loop
    perform public._task('approval', a, 'close_approvals', v_id, 'اعتماد إغلاق: ' || coalesce(p_label, ''), 'بانتظار اعتمادك قبل الإغلاق.', v_late);
    perform public._notify(a, 'info', 'close_approval', 'بانتظار اعتمادك: ' || coalesce(p_label, ''), null, '/team');
  end loop;
  return false;
end $$;

create or replace function public.send_admin_message(p_title text, p_body text, p_priority text, p_users uuid[], p_roles text[], p_all boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_id uuid; r uuid; v_n int := 0; v_aud text;
begin
  if not public.is_admin() then raise exception 'FORBIDDEN'; end if;
  if coalesce(btrim(p_title), '') = '' or coalesce(btrim(p_body), '') = '' then raise exception 'EMPTY_MESSAGE'; end if;
  if p_priority not in ('normal', 'important', 'urgent') then raise exception 'BAD_PRIORITY'; end if;
  v_aud := case when p_all then 'الجميع' when coalesce(array_length(p_roles, 1), 0) > 0 then 'أدوار: ' || array_to_string(p_roles, '، ')
                else 'أفراد' end;
  insert into public.admin_messages (sender_id, title, body, priority, audience)
  values (auth.uid(), btrim(p_title), btrim(p_body), p_priority, v_aud) returning id into v_id;
  for r in
    select distinct u.id from public.users u
     where u.is_active and u.id <> auth.uid()
       and (coalesce(p_all, false) or u.id = any (coalesce(p_users, '{}'))
            or public._has_role_key(u.id, coalesce(p_roles, '{}')))
  loop
    insert into public.message_recipients (message_id, user_id) values (v_id, r);
    perform public._notify(r, case when p_priority = 'urgent' then 'urgent' else 'info' end, 'message',
      case p_priority when 'urgent' then 'رسالة عاجلة: ' when 'important' then 'رسالة مهمة: ' else 'رسالة: ' end || btrim(p_title),
      left(btrim(p_body), 200), '/home');
    v_n := v_n + 1;
  end loop;
  if v_n = 0 then raise exception 'NO_RECIPIENTS'; end if;
  return jsonb_build_object('id', v_id, 'count', v_n);
end $$;

create or replace function public.people_with_custody() returns table (user_id uuid, full_name text, role_name text, items int)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public._is_any_keeper() then raise exception 'NOT_ALLOWED'; end if;
  return query
    select u.id, u.full_name::text, public._role_names(u.id)::text,
           (select count(*)::int from public.holders h join public.v_stock s on s.holder_id = h.id and s.qty > 0
             where h.kind = 'user' and h.user_id = u.id)
      from public.users u
     where u.is_active
     order by (select max(t.created_at) from public.transfers t join public.holders h on h.id in (t.from_holder, t.to_holder)
                where h.kind = 'user' and h.user_id = u.id) desc nulls last, u.full_name;
end $$;

-- the receipt shows all the receiver's roles
create or replace function public.transfer_receipt(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare t public.transfers%rowtype;
begin
  select * into t from public.transfers where id = p_id;
  if not found then return null; end if;
  if not (public.is_admin() or t.created_by = auth.uid() or t.receiver_user_id = auth.uid()
          or (t.from_holder is not null and public.can_see_holder(t.from_holder))
          or (t.to_holder is not null and public.can_see_holder(t.to_holder))) then
    return null;
  end if;
  return jsonb_build_object(
    'doc_no', t.doc_no, 'type', t.type, 'status', t.status, 'at', coalesce(t.confirmed_at, t.sent_at),
    'from', coalesce(public._holder_label(t.from_holder), (select name from public.external_parties where id = t.source_party_id)),
    'to', public._holder_label(t.to_holder),
    'to_role', (select case h.kind when 'user' then public._role_names(h.user_id)
                                   when 'party' then 'مقاول' when 'warehouse' then 'مستودع' when 'apartment' then 'شقة' else '' end
                  from public.holders h where h.id = t.to_holder),
    'project', (select p.name from public.holders h join public.projects p on p.id = h.project_id
                 where h.id in (t.to_holder, t.from_holder) limit 1),
    'lines', (select coalesce(jsonb_agg(jsonb_build_object('name', i.name, 'qty', coalesce(l.qty_received, l.qty),
                                                            'unit', u.name, 'condition', l.condition) order by l.created_at), '[]')
                from public.transfer_lines l join public.items i on i.id = l.item_id join public.units u on u.id = l.unit_id
               where l.transfer_id = t.id and coalesce(l.qty_received, l.qty) > 0));
end $$;

-- get_me: same shape as before, the role parts are the union of the person's roles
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
    'role_name', public._role_names(u.id),
    'role_ids', (select jsonb_agg(ur.role_id) from public.user_roles ur where ur.user_id = u.id),
    'role_keys', (select jsonb_agg(ro.key) from public.user_roles ur join public.roles ro on ro.id = ur.role_id where ur.user_id = u.id),
    'kind', r.kind,
    'department', (select string_agg(d.name, '، ' order by d.name) from public.departments d
                    where d.id = u.department_id),
    'manager_name', (select string_agg(m.full_name, '، ' order by m.full_name) from public.reporting_lines rl
                      join public.users m on m.id = rl.manager_id where rl.user_id = u.id),
    'session_ok', exists (select 1 from auth.sessions s
                           where s.id = nullif(auth.jwt() ->> 'session_id', '')::uuid and s.user_id = u.id),
    'role_screens', coalesce((select jsonb_object_agg(x.screen_key, x.visible) from (
                                select rs.screen_key, bool_or(rs.visible) as visible from public.role_screens rs
                                  join public.user_roles ur on ur.role_id = rs.role_id where ur.user_id = u.id
                                 group by rs.screen_key) x), '{}'::jsonb),
    'role_placement', coalesce((select jsonb_object_agg(x.screen_key, x.placement) from (
                                select distinct on (rs.screen_key) rs.screen_key, rs.placement from public.role_screens rs
                                  join public.user_roles ur on ur.role_id = rs.role_id
                                  join public.roles ro on ro.id = rs.role_id
                                 where ur.user_id = u.id
                                 order by rs.screen_key, rs.visible desc, (rs.role_id = u.role_id) desc, ro.sort) x), '{}'::jsonb),
    'user_screens', coalesce((select jsonb_agg(jsonb_build_object('key', us.screen_key, 'visible', us.visible,
                                                                  'sort', us.sort_order, 'placement', us.placement))
                                from public.user_screens us where us.user_id = u.id), '[]'::jsonb),
    'role_order', coalesce((select jsonb_object_agg(x.screen_key, x.o) from (
                              select rs.screen_key, min(rs.sort_order) as o from public.role_screens rs
                                join public.user_roles ur on ur.role_id = rs.role_id
                               where ur.user_id = u.id and rs.sort_order is not null group by rs.screen_key) x), '{}'::jsonb),
    'prefs', (select to_jsonb(p) from public.user_prefs p where p.user_id = u.id),
    'labels', coalesce((select st.value from public.settings st where st.key = 'labels'), '{}'::jsonb),
    'dash_default', coalesce((select st.value -> r.key from public.settings st where st.key = 'dashboard_defaults'),
                                 (select st.value -> '*' from public.settings st where st.key = 'dashboard_defaults'), '{}'::jsonb),
    'nav_mode', r.nav_mode,
    'is_keeper', exists (select 1 from public.warehouse_keepers k where k.user_id = u.id) or exists (select 1 from public.warehouses w where w.keeper_id = u.id),
    'role_perms', coalesce((select jsonb_agg(distinct rp.permission_key) from public.role_permissions rp
                             join public.user_roles ur on ur.role_id = rp.role_id where ur.user_id = u.id), '[]'::jsonb),
    'user_perms', coalesce((select jsonb_object_agg(o.permission_key, o.granted)
                             from public.user_permission_overrides o where o.user_id = u.id), '{}'::jsonb)
  ) end
  from (select auth.uid() as uid) me
  left join public.users u on u.id = me.uid
  left join public.roles r on r.id = u.role_id
$$;

