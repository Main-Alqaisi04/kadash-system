-- Drivers deliver to project staff, contractors and apartments of any project (they carry goods between sites).
create or replace function public.can_receive_for(p_kind text, p_ref uuid, p_project uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_admin() or public.has_perm('warehouse.edit')
    or exists (select 1 from public.users u join public.roles r on r.id = u.role_id
                where u.id = auth.uid() and r.key in ('driver', 'driver_secondary') and p_kind <> 'warehouse')
    or case p_kind
    when 'warehouse' then true
    when 'user' then exists (
      select 1 from public.users u join public.roles r on r.id = u.role_id
       where u.id = p_ref and u.is_active and (
            r.key in ('driver', 'driver_secondary')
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
