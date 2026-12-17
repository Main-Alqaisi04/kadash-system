-- R1 fixes (items 13, 58): the reason of a balance correction is optional (every change is still recorded in the history).
create or replace function public.correct_balance(p_holder uuid, p_item uuid, p_cond text, p_new_qty numeric, p_reason text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_cur numeric; v_delta numeric; v_id uuid; v_reason text := coalesce(nullif(btrim(p_reason), ''), 'تصحيح رصيد');
begin
  if not (public.is_admin() or public.has_perm('warehouse.edit')) then raise exception 'NOT_ALLOWED'; end if;
  if p_new_qty is null then raise exception 'INVALID_QTY'; end if;
  select coalesce(sum(qty), 0) into v_cur from public.v_stock where holder_id = p_holder and item_id = p_item and condition = p_cond;
  v_delta := p_new_qty - v_cur;
  if v_delta = 0 then raise exception 'NO_CHANGE'; end if;
  perform set_config('app.audit_reason', v_reason, true);
  if v_delta > 0 then
    v_id := public._new_transfer('correction', null, p_holder, auth.uid(), null, null, 'confirmed', null, v_reason,
      jsonb_build_array(jsonb_build_object('item_id', p_item, 'condition', p_cond, 'qty', v_delta)), null, false);
  else
    v_id := public._new_transfer('correction', p_holder, null, auth.uid(), null, null, 'confirmed', null, v_reason,
      jsonb_build_array(jsonb_build_object('item_id', p_item, 'condition', p_cond, 'qty', -v_delta)), null, false);
  end if;
  return jsonb_build_object('id', v_id, 'delta', v_delta);
end $$;

-- Fixing a wrong unit (حبة / زوج / متر…) of an item that already has movements: admin only, audited; the movement lines follow.
create or replace function public.change_item_unit(p_item uuid, p_unit uuid, p_reason text default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'FORBIDDEN'; end if;
  if not exists (select 1 from public.units where id = p_unit) then raise exception 'NOT_FOUND'; end if;
  perform set_config('app.audit_reason', coalesce(nullif(btrim(p_reason), ''), 'تصحيح وحدة المادة'), true);
  update public.items set unit_id = p_unit where id = p_item and unit_id <> p_unit;
  update public.transfer_lines set unit_id = p_unit where item_id = p_item and unit_id <> p_unit;
  delete from public.unit_conversions where item_id = p_item and unit_id = p_unit;
end $$;
revoke execute on function public.change_item_unit(uuid, uuid, text) from public, anon;
grant execute on function public.change_item_unit(uuid, uuid, text) to authenticated, service_role;
