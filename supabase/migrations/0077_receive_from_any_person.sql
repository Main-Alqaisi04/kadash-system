-- FIXES_R1 item 88/90: "استلام بضاعة من موظف" lists EVERY active employee (recent first), not only those who hold something now.
-- A person who holds nothing is allowed: the balance may go negative and the admin corrects it (the global
-- settings.custody.block_over_balance switch, checked inside _new_transfer, stays the only hard stop).
create or replace function public.people_with_custody() returns table (user_id uuid, full_name text, role_name text, items int)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public._is_any_keeper() then raise exception 'NOT_ALLOWED'; end if;
  return query
    select u.id, u.full_name::text, r.name_ar::text,
           (select count(*)::int from public.holders h join public.v_stock s on s.holder_id = h.id and s.qty > 0
             where h.kind = 'user' and h.user_id = u.id)
      from public.users u
      left join public.roles r on r.id = u.role_id
     where u.is_active
     order by (select max(t.created_at) from public.transfers t join public.holders h on h.id in (t.from_holder, t.to_holder)
                where h.kind = 'user' and h.user_id = u.id) desc nulls last, u.full_name;
end $$;

-- p_from_holder may be a user's holder id (as before) OR the user id itself (person with no holder yet).
create or replace function public.take_back(p_warehouse uuid, p_from_holder uuid, p_lines jsonb, p_notes text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_to uuid; v_id uuid; v_doc text; v_user uuid; v_from uuid; v_lines jsonb;
begin
  if not exists (select 1 from public.warehouses where id = p_warehouse) then raise exception 'NOT_FOUND'; end if;
  if not public.can_edit_wh(p_warehouse) then raise exception 'NOT_ALLOWED'; end if;
  select h.user_id, h.id into v_user, v_from from public.holders h where h.id = p_from_holder and h.kind = 'user';
  if v_user is null then
    select u.id into v_user from public.users u where u.id = p_from_holder and u.is_active;
    if v_user is null then raise exception 'NOT_FOUND'; end if;
    v_from := public.holder_for('user', v_user, null);
  end if;
  if p_lines is null or jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) = 0 then raise exception 'NO_LINES'; end if;
  select jsonb_agg(jsonb_build_object('item_id', l ->> 'item_id', 'condition', coalesce(l ->> 'condition', 'used'), 'qty', (l ->> 'qty')::numeric))
    into v_lines from jsonb_array_elements(p_lines) l;
  if exists (select 1 from jsonb_array_elements(v_lines) l
              where (l ->> 'item_id') is null or (l ->> 'condition') not in ('new', 'used', 'damaged') or (l ->> 'qty') is null or (l ->> 'qty')::numeric <= 0) then
    raise exception 'NO_LINES';
  end if;
  v_to := public.holder_for('warehouse', p_warehouse, null);
  v_id := public._new_transfer('return', v_from, v_to, auth.uid(), null, null, 'confirmed', p_notes, null, v_lines);
  select doc_no into v_doc from public.transfers where id = v_id;
  if v_user <> auth.uid() then
    perform public._notify(v_user, 'info', 'transfer_confirmed', 'استلم أمين المستودع منك مواد ' || v_doc, public._holder_label(v_to), '/transfers/' || v_id);
  end if;
  return jsonb_build_object('id', v_id, 'doc_no', v_doc);
end $$;
