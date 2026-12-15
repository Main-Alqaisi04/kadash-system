-- Security review of 0037: a keeper may take back from any person (owner requirement), but never more than the person holds
-- (whatever the optional "block over balance" setting says), and the person is told what was taken from their custody.
create or replace function public.take_back(p_warehouse uuid, p_from_holder uuid, p_lines jsonb, p_notes text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_to uuid; v_id uuid; v_doc text; v_user uuid; e record;
begin
  if not exists (select 1 from public.warehouses where id = p_warehouse) then raise exception 'NOT_FOUND'; end if;
  if not public.can_edit_wh(p_warehouse) then raise exception 'NOT_ALLOWED'; end if;
  select h.user_id into v_user from public.holders h where h.id = p_from_holder and h.kind = 'user';
  if v_user is null then raise exception 'NOT_FOUND'; end if;
  if p_lines is null or jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) = 0 then raise exception 'NO_LINES'; end if;
  -- hard cap: per item + condition, the sum of the lines must not exceed what the person holds
  for e in
    select (l ->> 'item_id')::uuid as item_id, coalesce(l ->> 'condition', 'new') as cond, sum((l ->> 'qty')::numeric) as q
      from jsonb_array_elements(p_lines) l group by 1, 2
  loop
    if e.q <= 0 or e.q > coalesce((select s.qty from public.v_stock s where s.holder_id = p_from_holder and s.item_id = e.item_id and s.condition::text = e.cond), 0) then
      raise exception 'INSUFFICIENT_STOCK';
    end if;
  end loop;
  v_to := public.holder_for('warehouse', p_warehouse, null);
  v_id := public._new_transfer('return', p_from_holder, v_to, auth.uid(), null, null, 'confirmed', p_notes, null, p_lines);
  select doc_no into v_doc from public.transfers where id = v_id;
  if v_user <> auth.uid() then
    perform public._notify(v_user, 'info', 'transfer_confirmed', 'استلم أمين المستودع منك مواد ' || v_doc, public._holder_label(v_to), '/transfers/' || v_id);
  end if;
  return jsonb_build_object('id', v_id, 'doc_no', v_doc);
end $$;
