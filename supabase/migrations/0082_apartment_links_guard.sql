-- Security review of 0081: the in-use check ran as the caller, so RLS could hide tickets / ratings from a project editor and let the delete
-- unlink them. The check is now a SECURITY DEFINER helper that sees every row and returns only a boolean.
create or replace function public.apartment_has_links(p_apartment uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.maintenance_tickets t where t.apartment_id = p_apartment)
      or exists (select 1 from public.customer_feedback c where c.apartment_id = p_apartment);
$$;
revoke execute on function public.apartment_has_links(uuid) from public, anon;
grant execute on function public.apartment_has_links(uuid) to authenticated, service_role;

create or replace function public.save_project_structure(p_project uuid, p_floors jsonb) returns jsonb
language plpgsql security invoker set search_path = public as $$
declare
  v_b uuid; v_floor uuid; v_id uuid; v_no int; f jsonb; a jsonb; r record;
  v_keep_f int[] := '{}'; v_keep_a uuid[] := '{}'; v_n_apts int := 0;
begin
  if p_floors is null or jsonb_typeof(p_floors) <> 'array' then raise exception 'BAD_STRUCTURE'; end if;
  if not exists (select 1 from public.projects where id = p_project) then raise exception 'NOT_FOUND'; end if;
  select id into v_b from public.buildings where project_id = p_project order by created_at, id limit 1;
  if v_b is null then
    insert into public.buildings (project_id, name) values (p_project, 'المبنى الرئيسي') returning id into v_b;
  end if;
  for f in select * from jsonb_array_elements(p_floors) loop
    v_no := (f ->> 'number')::int;
    if v_no is null or v_no = any (v_keep_f) then raise exception 'BAD_STRUCTURE'; end if;
    insert into public.floors (building_id, number) values (v_b, v_no) on conflict (building_id, number) do nothing;
    select id into v_floor from public.floors where building_id = v_b and number = v_no;
    v_keep_f := v_keep_f || v_no;
    for a in select * from jsonb_array_elements(coalesce(f -> 'apartments', '[]'::jsonb)) loop
      if btrim(coalesce(a ->> 'number', '')) = '' then raise exception 'BAD_STRUCTURE'; end if;
      v_id := null;
      if nullif(a ->> 'id', '') is not null then
        select id into v_id from public.apartments where id = (a ->> 'id')::uuid and floor_id = v_floor;
      end if;
      if v_id is null then
        select id into v_id from public.apartments where floor_id = v_floor and number = btrim(a ->> 'number');
      end if;
      if v_id is null then
        insert into public.apartments (floor_id, number, area)
        values (v_floor, btrim(a ->> 'number'), nullif(a ->> 'area', '')::numeric) returning id into v_id;
      else
        update public.apartments set number = btrim(a ->> 'number'), area = nullif(a ->> 'area', '')::numeric where id = v_id;
      end if;
      v_keep_a := v_keep_a || v_id;
      v_n_apts := v_n_apts + 1;
    end loop;
  end loop;
  -- removed apartments, then removed floors (only when unused)
  for r in select a2.id, a2.number from public.apartments a2 join public.floors f2 on f2.id = a2.floor_id
            where f2.building_id = v_b and a2.id <> all (v_keep_a) loop
    -- tickets and ratings link to an apartment with ON DELETE SET NULL, which would silently unlink them: refuse explicitly
    if public.apartment_has_links(r.id) then
      raise exception 'IN_USE: الشقة %', r.number;
    end if;
    begin
      delete from public.apartments where id = r.id;
    exception when foreign_key_violation then
      raise exception 'IN_USE: الشقة %', r.number;
    end;
  end loop;
  for r in select f3.id, f3.number from public.floors f3 where f3.building_id = v_b and f3.number <> all (v_keep_f) loop
    begin
      delete from public.floors where id = r.id;
    exception when foreign_key_violation then
      raise exception 'IN_USE: الطابق %', r.number;
    end;
  end loop;
  return jsonb_build_object('floors', coalesce(array_length(v_keep_f, 1), 0), 'apartments', v_n_apts);
end $$;
revoke execute on function public.save_project_structure(uuid, jsonb) from public, anon;
grant execute on function public.save_project_structure(uuid, jsonb) to authenticated, service_role;
