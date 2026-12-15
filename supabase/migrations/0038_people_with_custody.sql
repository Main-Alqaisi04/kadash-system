-- V3 R1-C: the keeper's person list for "استلام بضاعة": everyone who holds something now (keepers/admin only).
create or replace function public.people_with_custody() returns table (user_id uuid, full_name text, role_name text, items int)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public._is_any_keeper() then raise exception 'NOT_ALLOWED'; end if;
  return query
    select u.id, u.full_name::text, r.name_ar::text, count(*)::int
      from public.holders h
      join public.v_stock s on s.holder_id = h.id and s.qty > 0
      join public.users u on u.id = h.user_id
      left join public.roles r on r.id = u.role_id
     where h.kind = 'user' and u.is_active
     group by u.id, u.full_name, r.name_ar
     order by u.full_name;
end $$;
revoke execute on function public.people_with_custody() from public, anon;
grant execute on function public.people_with_custody() to authenticated, service_role;
