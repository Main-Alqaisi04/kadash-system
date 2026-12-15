-- Security review of 0030:
-- 1) a V3 shortage (the difference still sits on the sender) may be closed ONLY through close_shortage (admin, ledger-correct);
--    the old close_incident would move goods to/from the empty "loss" holder.
-- 2) reversing a confirmed transfer needs CURRENT authority over the sender's custody, not "I created it once".

do $$
declare d text; n text;
begin
  select pg_get_functiondef('public._close_incident_raw(uuid, text, uuid, text, text)'::regprocedure) into d;
  n := replace(d, 'if i.kind = ''rejected'' and p_resolution <> ''no_action'' then raise exception ''INVALID_RESOLUTION''; end if;',
    'if i.kind = ''rejected'' and p_resolution <> ''no_action'' then raise exception ''INVALID_RESOLUTION''; end if;
  if i.kind = ''shortage'' and not exists (select 1 from public.transfers c join public.holders hh on hh.id = c.to_holder
                                           where c.parent_id = i.transfer_id and c.type = ''correction'' and hh.kind = ''loss'') then
    raise exception ''USE_CLOSE_SHORTAGE'';
  end if;');
  if n = d then raise exception '_close_incident_raw: anchor not found'; end if;
  execute n;

  select pg_get_functiondef('public.reverse_transfer(uuid, text)'::regprocedure) into d;
  n := replace(d, 'if not (public.is_admin() or t.created_by = auth.uid() or public.can_act_for_holder(t.from_holder)) then raise exception ''NOT_ALLOWED''; end if;',
                  'if not (public.is_admin() or public.can_act_for_holder(t.from_holder)) then raise exception ''NOT_ALLOWED''; end if;');
  if n = d then raise exception 'reverse_transfer: gate not found'; end if;
  execute n;

  select pg_get_functiondef('public.transfer_detail(uuid)'::regprocedure) into d;
  n := replace(d, 'and (public.is_admin() or t.created_by = me or public.can_act_for_holder(t.from_holder));', 'and (public.is_admin() or public.can_act_for_holder(t.from_holder));');
  if n = d then raise exception 'transfer_detail: reverse gate not found'; end if;
  execute n;
end $$;
