-- R1 fixes (item 82): the default assign list = people who do maintenance work (technician role, or any role that has the
-- «مهام الصيانة» screen), not managers or other staff; p_all = true still lists everybody.
create or replace function public.staff_list(p_all boolean) returns table (id uuid, full_name text, role_name text)
language plpgsql stable security definer set search_path = public as $$
begin
  if not (public.is_admin() or public.has_perm('maintenance.edit')) then raise exception 'NOT_ALLOWED'; end if;
  return query select u.id, u.full_name, r.name_ar from public.users u join public.roles r on r.id = u.role_id
                where u.is_active and r.kind <> 'admin'
                  and (p_all or r.key = 'maintenance_tech'
                       or (r.kind = 'employee' and exists (select 1 from public.role_screens rs where rs.role_id = r.id and rs.screen_key = 'maintenance.jobs' and rs.visible)))
                order by u.full_name;
end $$;
