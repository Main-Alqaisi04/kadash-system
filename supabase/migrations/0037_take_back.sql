-- V3 R1-C: "استلام بضاعة" from ANY person. The keeper picks a person, sees what that person holds, ticks what came back,
-- and the return is confirmed right away (the keeper is the receiver; nothing waits on the person).

-- Who can take things back: admin or a keeper of some warehouse.
create or replace function public._is_any_keeper() returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_admin() or exists (select 1 from public.warehouse_keepers k where k.user_id = auth.uid())
$$;

-- What a person holds, per holder (a person has one holder per project). Keepers/admin only.
create or replace function public.person_stock(p_user uuid) returns table (holder_id uuid, project_id uuid, project_name text, item_id uuid, condition text, qty numeric)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public._is_any_keeper() then raise exception 'NOT_ALLOWED'; end if;
  return query
    select s.holder_id, h.project_id, p.name::text, s.item_id, s.condition::text, s.qty
      from public.holders h
      join public.v_stock s on s.holder_id = h.id
      left join public.projects p on p.id = h.project_id
     where h.kind = 'user' and h.user_id = p_user and s.qty > 0;
end $$;

-- Take goods back from a person's holder into a warehouse. Lines: [{item_id, condition, qty}].
create or replace function public.take_back(p_warehouse uuid, p_from_holder uuid, p_lines jsonb, p_notes text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_to uuid; v_id uuid; v_doc text;
begin
  if not exists (select 1 from public.warehouses where id = p_warehouse) then raise exception 'NOT_FOUND'; end if;
  if not public.can_edit_wh(p_warehouse) then raise exception 'NOT_ALLOWED'; end if;
  -- only a person's holder (not a warehouse, apartment or contractor)
  if not exists (select 1 from public.holders h where h.id = p_from_holder and h.kind = 'user') then raise exception 'NOT_FOUND'; end if;
  v_to := public.holder_for('warehouse', p_warehouse, null);
  v_id := public._new_transfer('return', p_from_holder, v_to, auth.uid(), null, null, 'confirmed', p_notes, null, p_lines);
  select doc_no into v_doc from public.transfers where id = v_id;
  return jsonb_build_object('id', v_id, 'doc_no', v_doc);
end $$;

revoke execute on function public._is_any_keeper(), public.person_stock(uuid), public.take_back(uuid, uuid, jsonb, text) from public, anon;
grant execute on function public.person_stock(uuid), public.take_back(uuid, uuid, jsonb, text) to authenticated, service_role;
