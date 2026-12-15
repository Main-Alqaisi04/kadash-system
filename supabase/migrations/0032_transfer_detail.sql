-- V3 R1-A.5: one RPC for the receipt screen (everything in one request), and every "تسليم بانتظارك" notification
-- opens that exact transfer.

create or replace function public.transfer_detail(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare t public.transfers%rowtype; me uuid := auth.uid(); v_resp boolean; v_cancel boolean; v_rev boolean;
begin
  select * into t from public.transfers where id = p_id;
  if not found then return null; end if;
  if not (public.is_admin() or t.created_by = me or t.receiver_user_id = me
          or (t.from_holder is not null and public.can_see_holder(t.from_holder))
          or (t.to_holder is not null and public.can_see_holder(t.to_holder))
          or exists (select 1 from public.tasks k where k.ref_table = 'transfers' and k.ref_id = p_id and k.assignee_id = me)) then
    return null;
  end if;
  v_resp := t.status = 'pending' and (t.receiver_user_id = me
            or exists (select 1 from public.holders h where h.id = t.to_holder and h.user_id = me)
            or public.can_edit_wh_holder(t.to_holder));
  v_cancel := t.status = 'pending' and (public.is_admin() or t.created_by = me
            or (t.from_holder is not null and (public.can_act_for_holder(t.from_holder) or public.can_edit_wh_holder(t.from_holder))));
  v_rev := t.status in ('confirmed', 'partial') and t.type in ('issue', 'handover', 'return') and t.from_holder is not null and t.to_holder is not null
           and not exists (select 1 from public.transfers x where x.reverses_id = p_id)
           and (public.is_admin() or t.created_by = me or public.can_act_for_holder(t.from_holder));
  return jsonb_build_object(
    'id', t.id, 'doc_no', t.doc_no, 'type', t.type, 'status', t.status, 'notes', t.notes, 'reason', t.reason,
    'sent_at', t.sent_at, 'confirmed_at', t.confirmed_at,
    'from', coalesce(public._holder_label(t.from_holder), (select name from public.external_parties where id = t.source_party_id)),
    'to', public._holder_label(t.to_holder),
    'sender', (select full_name from public.users where id = t.created_by),
    'receiver', (select full_name from public.users where id = t.receiver_user_id),
    'reverses', (select doc_no from public.transfers where id = t.reverses_id),
    'reversed_by', (select doc_no from public.transfers where reverses_id = t.id limit 1),
    'request', (select doc_no from public.material_requests where id = t.material_request_id),
    'can_respond', v_resp, 'can_cancel', v_cancel, 'can_reverse', v_rev,
    'lines', (select coalesce(jsonb_agg(jsonb_build_object(
                'id', l.id, 'item_id', l.item_id, 'name', i.name, 'unit', u.name, 'decimal', u.allow_decimal, 'class', i.item_class,
                'qty', l.qty, 'received', l.qty_received, 'condition', l.condition, 'condition_received', l.condition_received,
                'photo', l.photo_path) order by l.created_at, i.name), '[]')
                from public.transfer_lines l join public.items i on i.id = l.item_id join public.units u on u.id = l.unit_id
               where l.transfer_id = t.id),
    'shortages', (select coalesce(jsonb_agg(jsonb_build_object(
                'id', x.id, 'doc_no', x.doc_no, 'item', i.name, 'qty', x.qty, 'status', x.status, 'resolution', x.resolution,
                'loss_user', (select full_name from public.users where id = x.loss_user_id)) order by x.created_at), '[]')
                from public.incidents x left join public.items i on i.id = x.item_id
               where x.transfer_id = t.id and x.kind = 'shortage'));
end $$;
revoke execute on function public.transfer_detail(uuid) from public, anon;
grant execute on function public.transfer_detail(uuid) to authenticated, service_role;

do $$
declare d text; n text;
begin
  select pg_get_functiondef('public.create_transfer(text, uuid, text, uuid, uuid, uuid, uuid, jsonb, text, uuid)'::regprocedure) into d;
  n := replace(d, '''تسليم بانتظارك'', v_doc || '' من '' || v_sender, ''/tasks'')', '''تسليم بانتظارك'', v_doc || '' من '' || v_sender, ''/transfers/'' || v_id)');
  if n = d then raise exception 'create_transfer: notify link not found'; end if;
  execute n;
  select pg_get_functiondef('public.issue_request(uuid, uuid)'::regprocedure) into d;
  n := replace(d, '''طلبك جاهز للاستلام '' || q.doc_no, v_doc, ''/tasks'')', '''طلبك جاهز للاستلام '' || q.doc_no, v_doc, ''/transfers/'' || v_tid)');
  if n = d then raise exception 'issue_request: notify link not found'; end if;
  execute n;
end $$;
