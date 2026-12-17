-- Review fix: the design manager sees design requests through his ROLE, not through the broad customers.view permission
-- (which also opens customer ratings, phones and maintenance requests).
delete from public.role_permissions rp using public.roles r
 where rp.role_id = r.id and r.key = 'mgr_design' and rp.permission_key = 'customers.view';

create or replace function public.can_manage_design() returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_admin() or public._has_role_key(auth.uid(), array['mgr_design'])
$$;
revoke execute on function public.can_manage_design() from public, anon;
grant execute on function public.can_manage_design() to authenticated;

drop policy design_read on public.design_requests;
drop policy design_photos_read on public.design_request_photos;
create policy design_read on public.design_requests for select to authenticated using (public.can_manage_design());
create policy design_photos_read on public.design_request_photos for select to authenticated using (public.can_manage_design());

create or replace function public.design_set_status(p_id uuid, p_status text, p_notes text default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.can_manage_design() then raise exception 'NOT_ALLOWED'; end if;
  if p_status not in ('new', 'in_progress', 'done') then raise exception 'FIELDS_REQUIRED'; end if;
  update public.design_requests set status = p_status, notes = coalesce(nullif(btrim(p_notes), ''), notes) where id = p_id;
end $$;
grant execute on all functions in schema public to service_role;
