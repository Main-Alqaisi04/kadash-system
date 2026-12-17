-- Security review: two corrections of the same balance run one after the other (advisory lock), so the delta is never computed from a stale balance.
create or replace function public.correct_balance(p_holder uuid, p_item uuid, p_cond text, p_new_qty numeric, p_reason text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_cur numeric; v_delta numeric; v_id uuid; v_reason text := coalesce(nullif(btrim(p_reason), ''), 'تصحيح رصيد');
begin
  if not (public.is_admin() or public.has_perm('warehouse.edit')) then raise exception 'NOT_ALLOWED'; end if;
  if p_new_qty is null or p_new_qty < 0 then raise exception 'INVALID_QTY'; end if;
  perform pg_advisory_xact_lock(hashtext(p_holder::text || p_item::text || coalesce(p_cond, '')));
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

