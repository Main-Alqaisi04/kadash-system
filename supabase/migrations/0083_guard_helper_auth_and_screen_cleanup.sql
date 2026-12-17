-- Security review of 0082: the definer helper answers only for people who may edit the structure (admin or projects.edit).
create or replace function public.apartment_has_links(p_apartment uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select (public.is_admin() or public.has_perm('projects.edit')) and (
         exists (select 1 from public.maintenance_tickets t where t.apartment_id = p_apartment)
      or exists (select 1 from public.customer_feedback c where c.apartment_id = p_apartment));
$$;

-- R1B 8: the separate «الشقق» screen is gone (apartments live inside projects); its menu placements go with it.
delete from public.role_screens where screen_key = 'projects.apartments';
delete from public.user_screens where screen_key = 'projects.apartments';
