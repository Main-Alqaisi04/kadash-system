-- Security review of 0039 / 0040.
-- 1) A request without a location follows the SAME approval rule as a floor request (required + "green passes" setting).
-- 2) …and the same line validation as the floor path: quantity > 0, item exists, active, consumable; one line per item.
-- 3) take_back: the cap check and the ledger read ONE normalised copy of the lines (explicit condition, same default as _new_transfer).

create or replace function public.create_request_v3(p_project uuid, p_floor uuid, p_lines jsonb, p_note text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_id uuid; v_doc text; v_name text; r uuid; v_label text; e record; v_cls text; v_active boolean;
  v_ap jsonb := coalesce((select value from public.settings where key = 'approvals'), '{}'::jsonb);
  v_required boolean; v_green_auto boolean; v_need boolean; v_status text;
begin
  if p_floor is not null then
    if public._request_project('floor', null, p_floor) is distinct from p_project then raise exception 'NOT_FOUND'; end if;
    return public.create_request('floor', null, p_floor, p_lines, p_note);
  end if;
  if p_project is null or not public._can_request_for(p_project) then raise exception 'NOT_ALLOWED'; end if;
  if p_lines is null or jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) = 0 then raise exception 'NO_LINES'; end if;
  -- the same checks as _request_calc, on the quantities summed per item
  for e in select (l ->> 'item_id')::uuid as item, sum((l ->> 'qty')::numeric) as q from jsonb_array_elements(p_lines) l group by 1 loop
    if e.item is null then raise exception 'NOT_FOUND'; end if;
    if e.q is null or e.q <= 0 then raise exception 'INVALID_QTY'; end if;
    select i.item_class::text, i.active into v_cls, v_active from public.items i where i.id = e.item;
    if v_cls is null then raise exception 'NOT_FOUND'; end if;
    if v_cls <> 'consumable' then raise exception 'NOT_CONSUMABLE'; end if;
    if not v_active then raise exception 'NOT_FOUND'; end if;
  end loop;
  select full_name into v_name from public.users where id = auth.uid();
  -- no location = no colour: the approval rule is evaluated exactly as for a "none" colour on a floor
  v_required := coalesce((v_ap -> 'ops' -> 'material_request' ->> 'required')::boolean, true);
  v_green_auto := coalesce((v_ap -> 'material_requests' ->> 'green_auto')::boolean, true);
  v_need := v_required and not v_green_auto;
  v_status := case when v_need then 'pending_approval' else 'approved' end;
  insert into public.material_requests (doc_no, scope, apartment_id, floor_id, project_id, requested_by, requester_name, status, color, note)
  values (public.next_doc_no('MR'), 'project', null, null, p_project, auth.uid(), v_name, v_status, 'none', nullif(btrim(p_note), ''))
  returning id, doc_no into v_id, v_doc;
  insert into public.material_request_lines (request_id, item_id, unit_id, qty, expected_qty, cumulative_before, pct, color)
  select v_id, x.item, i.unit_id, x.q, null, 0, null, 'none'
    from (select (l ->> 'item_id')::uuid as item, sum((l ->> 'qty')::numeric) as q from jsonb_array_elements(p_lines) l group by 1) x
    join public.items i on i.id = x.item;
  v_label := 'مشروع ' || (select name from public.projects where id = p_project);
  if v_need then
    foreach r in array coalesce((select array_agg(x) from public._request_approvers(auth.uid()) x), '{}'::uuid[]) loop
      perform public._task('approval', r, 'material_requests', v_id, 'اعتماد طلب مواد ' || v_doc, v_name || ' · ' || v_label,
                           (select (value -> 'approval' ->> 'late')::numeric from public.settings where key = 'sla'));
      perform public._notify(r, 'info', 'request_approval', 'طلب مواد بانتظار اعتمادك ' || v_doc, v_label, '/requests/' || v_id);
    end loop;
  else
    foreach r in array coalesce((select array_agg(x) from public._keepers() x), '{}'::uuid[]) loop
      perform public._task('request', r, 'material_requests', v_id, 'تسليم طلب مواد ' || v_doc, v_label,
                           (select (value -> 'material_request' ->> 'late')::numeric from public.settings where key = 'sla'));
      perform public._notify(r, 'info', 'request_new', 'طلب مواد جديد ' || v_doc, v_name || ' · ' || v_label, '/requests/' || v_id);
    end loop;
  end if;
  return jsonb_build_object('id', v_id, 'doc_no', v_doc, 'status', v_status, 'color', 'none');
end $$;

create or replace function public.take_back(p_warehouse uuid, p_from_holder uuid, p_lines jsonb, p_notes text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_to uuid; v_id uuid; v_doc text; v_user uuid; e record; v_lines jsonb;
begin
  if not exists (select 1 from public.warehouses where id = p_warehouse) then raise exception 'NOT_FOUND'; end if;
  if not public.can_edit_wh(p_warehouse) then raise exception 'NOT_ALLOWED'; end if;
  select h.user_id into v_user from public.holders h where h.id = p_from_holder and h.kind = 'user';
  if v_user is null then raise exception 'NOT_FOUND'; end if;
  if p_lines is null or jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) = 0 then raise exception 'NO_LINES'; end if;
  -- ONE normalised copy: explicit condition (same default as _new_transfer), numeric qty
  select jsonb_agg(jsonb_build_object('item_id', l ->> 'item_id', 'condition', coalesce(l ->> 'condition', 'used'), 'qty', (l ->> 'qty')::numeric))
    into v_lines from jsonb_array_elements(p_lines) l;
  for e in
    select (l ->> 'item_id')::uuid as item_id, l ->> 'condition' as cond, sum((l ->> 'qty')::numeric) as q
      from jsonb_array_elements(v_lines) l group by 1, 2
  loop
    if e.item_id is null or e.cond not in ('new', 'used', 'damaged') or e.q is null or e.q <= 0
       or e.q > coalesce((select s.qty from public.v_stock s where s.holder_id = p_from_holder and s.item_id = e.item_id and s.condition::text = e.cond), 0) then
      raise exception 'INSUFFICIENT_STOCK';
    end if;
  end loop;
  v_to := public.holder_for('warehouse', p_warehouse, null);
  v_id := public._new_transfer('return', p_from_holder, v_to, auth.uid(), null, null, 'confirmed', p_notes, null, v_lines);
  select doc_no into v_doc from public.transfers where id = v_id;
  if v_user <> auth.uid() then
    perform public._notify(v_user, 'info', 'transfer_confirmed', 'استلم أمين المستودع منك مواد ' || v_doc, public._holder_label(v_to), '/transfers/' || v_id);
  end if;
  return jsonb_build_object('id', v_id, 'doc_no', v_doc);
end $$;
