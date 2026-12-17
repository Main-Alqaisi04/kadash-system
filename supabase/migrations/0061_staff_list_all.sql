-- 0060 follow-up: «all» still lists everybody (admins included); only the default list is limited to maintenance workers.
create or replace function public.staff_list(p_all boolean) returns table (id uuid, full_name text, role_name text)
language plpgsql stable security definer set search_path = public as $$
begin
  if not (public.is_admin() or public.has_perm('maintenance.edit')) then raise exception 'NOT_ALLOWED'; end if;
  return query select u.id, u.full_name, r.name_ar from public.users u join public.roles r on r.id = u.role_id
                where u.is_active
                  and (p_all or r.key = 'maintenance_tech'
                       or (r.kind = 'employee' and exists (select 1 from public.role_screens rs where rs.role_id = r.id and rs.screen_key = 'maintenance.jobs' and rs.visible)))
                order by u.full_name;
end $$;
