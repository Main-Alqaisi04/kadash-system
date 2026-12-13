-- Phase 3: warehouse, driver and custody handovers on top of the Phase 2 ledger.
-- All writes go through SECURITY DEFINER functions (audited by the table triggers). Balances still come only from
-- confirmed movements (v_stock). A confirmed movement is never edited: mistakes are fixed by correction transfers.

alter table public.transfers add column if not exists source_party_id uuid references public.external_parties(id);

-- ---------------------------------------------------------------------------
-- Tasks and notifications
-- ---------------------------------------------------------------------------
create table public.tasks (
  id           uuid primary key default gen_random_uuid(),
  type         text not null check (type in ('receive', 'deliver', 'maintenance', 'approval', 'evaluation',
                                             'incident', 'request', 'return')),
  assignee_id  uuid not null references public.users(id) on delete cascade,
  ref_table    text,
  ref_id       uuid,
  title        text not null,
  details      text,
  status       text not null default 'open' check (status in ('open', 'done', 'cancelled')),
  due_at       timestamptz,
  closed_at    timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  created_by   uuid default auth.uid()
);
create index tasks_assignee_idx on public.tasks (assignee_id, status);
create index tasks_ref_idx on public.tasks (ref_table, ref_id);

create table public.notifications (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.users(id) on delete cascade,
  severity    text not null default 'info' check (severity in ('urgent', 'info')),
  kind        text not null,
  title       text not null,
  body        text,
  link        text,
  read_at     timestamptz,
  created_at  timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------
-- Site staff who may act for apartments, floors and contractors of their projects.
create or replace function public.is_project_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_admin() or public.has_perm('custody.edit') or exists (
    select 1 from public.users u join public.roles r on r.id = u.role_id
     where u.id = auth.uid() and u.is_active and r.key in ('engineer', 'site_supervisor', 'project_manager'))
$$;

-- Apartment/floor/contractor custody is visible to the site staff of that project (extends Phase 2).
create or replace function public.can_see_holder(p_holder uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_admin() or exists (
    select 1 from public.holders h
      left join public.projects p on p.id = h.project_id
     where h.id = p_holder and (
           h.user_id = auth.uid()
        or (h.user_id is not null and public.in_my_team(h.user_id))
        or p.manager_id = auth.uid()
        or (h.project_id is not null and public.has_perm('custody.view')
            and h.project_id in (select public.my_project_ids()))
        or (h.kind in ('apartment', 'floor', 'party') and h.project_id in (select public.my_project_ids())
            and public.is_project_staff())
        or (h.kind = 'warehouse' and public.has_perm('warehouse.view'))
     )
  )
$$;

create or replace function public.can_act_for_holder(p_holder uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_admin() or exists (
    select 1 from public.holders h where h.id = p_holder and (
         h.user_id = auth.uid()
      or (h.kind in ('apartment', 'floor', 'party') and h.project_id in (select public.my_project_ids())
          and public.is_project_staff())
      or (h.kind = 'warehouse' and public.has_perm('warehouse.edit'))))
$$;

create or replace function public._holder_label(p uuid) returns text
language sql stable security definer set search_path = public as $$
  select (case h.kind
            when 'user' then (select full_name from public.users where id = h.user_id)
            when 'party' then (select name from public.external_parties where id = h.party_id)
            when 'warehouse' then (select name from public.warehouses where id = h.warehouse_id)
            when 'apartment' then 'شقة ' || (select number::text from public.apartments where id = h.apartment_id)
            when 'floor' then 'طابق ' || (select number::text from public.floors where id = h.floor_id)
            else 'فاقد قيد التحقيق' end)
         || coalesce(' · ' || (select name from public.projects where id = h.project_id), '')
    from public.holders h where h.id = p
$$;

-- Balance minus what is already promised in pending outgoing transfers (blocks double issue).
create or replace function public.available_qty(p_holder uuid, p_item uuid, p_cond text) returns numeric
language sql stable security definer set search_path = public as $$
  select coalesce((select sum(s.qty) from public.v_stock s
                    where s.holder_id = p_holder and s.item_id = p_item and s.condition = p_cond), 0)
       - coalesce((select sum(l.qty) from public.transfer_lines l join public.transfers t on t.id = l.transfer_id
                    where t.status = 'pending' and t.from_holder = p_holder
                      and l.item_id = p_item and l.condition = p_cond), 0)
$$;

create or replace function public.can_receive_for(p_kind text, p_ref uuid, p_project uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_admin() or public.has_perm('warehouse.edit') or case p_kind
    when 'warehouse' then true
    when 'user' then exists (
      select 1 from public.users u join public.roles r on r.id = u.role_id
       where u.id = p_ref and u.is_active and (
            r.key in ('driver', 'driver_secondary')
         or public.in_my_team(p_ref)
         or exists (select 1 from public.user_projects a join public.user_projects b on b.project_id = a.project_id
                     where a.user_id = p_ref and b.user_id = auth.uid())))
    when 'party' then exists (select 1 from public.external_parties e
                               where e.id = p_ref and e.kind = 'contractor'
                                 and (e.project_id is null or e.project_id in (select public.my_project_ids())))
    when 'apartment' then p_project in (select public.my_project_ids())
    when 'floor' then p_project in (select public.my_project_ids())
    else false end
$$;

create or replace function public._notify(p_user uuid, p_sev text, p_kind text, p_title text, p_body text, p_link text)
returns void language sql security definer set search_path = public as $$
  insert into public.notifications (user_id, severity, kind, title, body, link)
  values (p_user, p_sev, p_kind, p_title, p_body, p_link)
$$;

create or replace function public._task(p_type text, p_assignee uuid, p_ref_table text, p_ref uuid, p_title text,
                                         p_details text, p_hours numeric default null) returns void
language sql security definer set search_path = public as $$
  insert into public.tasks (type, assignee_id, ref_table, ref_id, title, details, due_at)
  values (p_type, p_assignee, p_ref_table, p_ref, p_title, p_details,
          case when p_hours is not null then now() + make_interval(secs => (p_hours * 3600)::int) end)
$$;

create or replace function public._handover_late_hours() returns numeric
language sql stable security definer set search_path = public as $$
  select coalesce((select (value -> 'handover' ->> 'late')::numeric from public.settings where key = 'sla'), 24)
$$;

-- Admins, plus the managers of the people involved (decision: shortages alert the manager and the admin).
create or replace function public._alert_recipients(p_transfer uuid) returns setof uuid
language sql stable security definer set search_path = public as $$
  select distinct x from (
    select u.id as x from public.users u join public.roles r on r.id = u.role_id where r.kind = 'admin' and u.is_active
    union
    select rl.manager_id from public.reporting_lines rl
     where rl.user_id in (
       select t.created_by from public.transfers t where t.id = p_transfer
       union select t.receiver_user_id from public.transfers t where t.id = p_transfer
       union select h.user_id from public.transfers t join public.holders h on h.id in (t.from_holder, t.to_holder)
              where t.id = p_transfer)
    union
    select p.manager_id from public.transfers t join public.holders h on h.id in (t.from_holder, t.to_holder)
      join public.projects p on p.id = h.project_id where t.id = p_transfer
  ) a where x is not null
$$;

-- ---------------------------------------------------------------------------
-- Core: create a transfer with its lines (internal)
-- ---------------------------------------------------------------------------
create or replace function public._new_transfer(
  p_type text, p_from uuid, p_to uuid, p_confirmer uuid, p_parent uuid, p_chain uuid, p_status text,
  p_notes text, p_reason text, p_lines jsonb, p_source_party uuid default null, p_check boolean default true
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_id uuid; v_prefix text; e jsonb; v_item record; v_qty numeric; v_cond text;
begin
  if p_lines is null or jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) = 0 then
    raise exception 'NO_LINES';
  end if;
  if p_check and p_from is not null then
    for v_item in
      select (x ->> 'item_id')::uuid as item_id, coalesce(x ->> 'condition', 'used') as cond, sum((x ->> 'qty')::numeric) as q
        from jsonb_array_elements(p_lines) x group by 1, 2
    loop
      if public.available_qty(p_from, v_item.item_id, v_item.cond) < v_item.q then
        raise exception 'INSUFFICIENT_STOCK';
      end if;
    end loop;
  end if;
  v_prefix := case p_type when 'receive_in' then 'RC' when 'issue' then 'IS' when 'handover' then 'HO'
                          when 'return' then 'RT' when 'consume' then 'CN' when 'correction' then 'CR' else 'MV' end;
  insert into public.transfers (doc_no, type, from_holder, to_holder, receiver_user_id, parent_id, chain_id, status,
                                notes, reason, sent_at, confirmed_at, source_party_id)
  values (public.next_doc_no(v_prefix), p_type, p_from, p_to, p_confirmer, p_parent, p_chain, p_status,
          p_notes, p_reason, now(), case when p_status = 'confirmed' then now() end, p_source_party)
  returning id into v_id;
  if p_chain is null then update public.transfers set chain_id = v_id where id = v_id; end if;
  for e in select * from jsonb_array_elements(p_lines) loop
    v_qty := (e ->> 'qty')::numeric;
    v_cond := coalesce(e ->> 'condition', 'used');
    if v_qty is null or v_qty <= 0 then raise exception 'INVALID_QTY'; end if;
    select i.id, i.unit_id, u.allow_decimal into v_item
      from public.items i join public.units u on u.id = i.unit_id where i.id = (e ->> 'item_id')::uuid;
    if not found then raise exception 'ITEM_NOT_FOUND'; end if;
    if not v_item.allow_decimal and v_qty <> trunc(v_qty) then raise exception 'FRACTION_NOT_ALLOWED'; end if;
    insert into public.transfer_lines (transfer_id, item_id, unit_id, qty, qty_received, condition, line_note)
    values (v_id, v_item.id, v_item.unit_id, v_qty, case when p_status = 'confirmed' then v_qty end, v_cond, e ->> 'note');
  end loop;
  return v_id;
end $$;

-- ---------------------------------------------------------------------------
-- Receive goods into a warehouse from a supplier (the keeper counts; confirmed at once)
-- ---------------------------------------------------------------------------
create or replace function public.receive_goods(p_warehouse uuid, p_party uuid, p_lines jsonb, p_notes text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_to uuid; v_id uuid; v_doc text;
begin
  if not (public.is_admin() or public.has_perm('warehouse.edit')) then raise exception 'NOT_ALLOWED'; end if;
  if not exists (select 1 from public.warehouses where id = p_warehouse) then raise exception 'NOT_FOUND'; end if;
  v_to := public.holder_for('warehouse', p_warehouse, null);
  v_id := public._new_transfer('receive_in', null, v_to, auth.uid(), null, null, 'confirmed', p_notes, null, p_lines, p_party);
  select doc_no into v_doc from public.transfers where id = v_id;
  return jsonb_build_object('id', v_id, 'doc_no', v_doc);
end $$;

-- ---------------------------------------------------------------------------
-- Send goods: issue (warehouse → someone), handover ("سلّمت لفلان"), return (surplus → warehouse)
-- ---------------------------------------------------------------------------
create or replace function public.create_transfer(
  p_type text, p_from uuid, p_to_kind text, p_to_ref uuid, p_to_project uuid, p_confirmer uuid,
  p_chain uuid, p_lines jsonb, p_notes text default null
) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_from record; v_to uuid; v_confirmer uuid; v_parent uuid; v_chain uuid; v_id uuid; v_doc text;
  v_sender text; v_receiver text; v_hours numeric;
begin
  select h.id, h.kind into v_from from public.holders h where h.id = p_from;
  if not found then raise exception 'NOT_FOUND'; end if;
  if p_type = 'issue' then
    if v_from.kind <> 'warehouse' or not (public.is_admin() or public.has_perm('warehouse.edit')) then
      raise exception 'NOT_ALLOWED';
    end if;
  elsif p_type in ('handover', 'return') then
    if v_from.kind = 'warehouse' or not public.can_act_for_holder(p_from) then raise exception 'NOT_ALLOWED'; end if;
    if p_type = 'return' and p_to_kind <> 'warehouse' then raise exception 'NOT_ALLOWED'; end if;
    if p_type = 'handover' and p_to_kind = 'warehouse' then raise exception 'NOT_ALLOWED'; end if;
  else
    raise exception 'NOT_ALLOWED';
  end if;
  if not public.can_receive_for(p_to_kind, p_to_ref, p_to_project) then raise exception 'NOT_ALLOWED_RECEIVER'; end if;

  v_to := public.holder_for(p_to_kind, p_to_ref, case when p_to_kind = 'warehouse' then null else p_to_project end);
  if v_to = p_from then raise exception 'SAME_HOLDER'; end if;

  v_confirmer := case p_to_kind
    when 'user' then p_to_ref
    when 'warehouse' then coalesce((select keeper_id from public.warehouses where id = p_to_ref), p_confirmer)
    else p_confirmer end;
  if v_confirmer is null then raise exception 'CONFIRMER_REQUIRED'; end if;
  if not exists (select 1 from public.users where id = v_confirmer and is_active) then raise exception 'CONFIRMER_REQUIRED'; end if;

  -- chain: continue the operation this goods belong to
  if p_chain is not null then
    select x.chain_id, x.id into v_chain, v_parent from public.transfers x
     where x.chain_id = p_chain and x.to_holder = p_from and x.status in ('confirmed', 'partial', 'closed')
     order by x.confirmed_at desc nulls last limit 1;
    v_chain := coalesce(v_chain, p_chain);
  end if;

  v_id := public._new_transfer(p_type, p_from, v_to, v_confirmer, v_parent, v_chain, 'pending', p_notes, null, p_lines);
  select doc_no into v_doc from public.transfers where id = v_id;
  v_sender := public._holder_label(p_from);
  v_receiver := public._holder_label(v_to);
  v_hours := public._handover_late_hours();

  perform public._task('receive', v_confirmer, 'transfers', v_id, 'استلام من ' || v_sender, v_doc, v_hours);
  if auth.uid() <> v_confirmer then
    perform public._task('deliver', auth.uid(), 'transfers', v_id, 'بانتظار تأكيد ' || v_receiver, v_doc, v_hours);
  end if;
  perform public._notify(v_confirmer, 'info', 'transfer_pending', 'تسليم بانتظارك', v_doc || ' من ' || v_sender, '/tasks');
  return jsonb_build_object('id', v_id, 'doc_no', v_doc);
end $$;

-- ---------------------------------------------------------------------------
-- The receiver answers: full / partial / reject. p_lines = [{line_id, qty_received}] (partial only)
-- ---------------------------------------------------------------------------
create or replace function public.respond_transfer(
  p_id uuid, p_decision text, p_lines jsonb default '[]', p_note text default null, p_photo text default null
) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  t public.transfers%rowtype; l record; v_given numeric; v_rec numeric;
  v_all_full boolean := true; v_all_zero boolean := true; v_status text; v_short jsonb := '[]'::jsonb;
  v_short_id uuid; v_loss uuid; v_to_user uuid; r uuid; v_text text; v_chain uuid; v_changed boolean;
begin
  select * into t from public.transfers where id = p_id for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if t.status <> 'pending' then raise exception 'NOT_PENDING'; end if;
  if not (public.is_admin() or t.receiver_user_id = auth.uid()
          or exists (select 1 from public.holders h where h.id = t.to_holder and h.user_id = auth.uid())
          or (exists (select 1 from public.holders h where h.id = t.to_holder and h.kind = 'warehouse')
              and public.has_perm('warehouse.edit'))) then
    raise exception 'NOT_ALLOWED';
  end if;
  if p_decision not in ('full', 'partial', 'reject') then raise exception 'INVALID_DECISION'; end if;

  for l in select * from public.transfer_lines where transfer_id = p_id loop
    if p_decision = 'full' then v_rec := l.qty;
    elsif p_decision = 'reject' then v_rec := 0;
    else
      select (x ->> 'qty_received')::numeric into v_given
        from jsonb_array_elements(p_lines) x where (x ->> 'line_id')::uuid = l.id;
      v_rec := least(l.qty, greatest(0, coalesce(v_given, l.qty)));
    end if;
    if v_rec <> l.qty then v_all_full := false; end if;
    if v_rec <> 0 then v_all_zero := false; end if;
    update public.transfer_lines
       set qty_received = v_rec,
           line_note = coalesce(nullif(p_note, ''), line_note),
           photo_path = case when v_rec <> l.qty then coalesce(p_photo, photo_path) else photo_path end
     where id = l.id;
  end loop;

  v_status := case when v_all_full then 'confirmed' when v_all_zero then 'rejected' else 'partial' end;
  if v_status <> 'confirmed' and coalesce(btrim(p_note), '') = '' then raise exception 'NOTE_REQUIRED'; end if;

  update public.transfers
     set status = v_status, confirmed_at = now(), notes = coalesce(nullif(p_note, ''), notes)
   where id = p_id;

  update public.tasks set status = 'done', closed_at = now()
   where ref_table = 'transfers' and ref_id = p_id and status = 'open' and type in ('receive', 'deliver');

  -- shortage: the missing part leaves the sender and is parked in "فاقد قيد التحقيق"
  if v_status = 'partial' and t.from_holder is not null then
    select coalesce(jsonb_agg(jsonb_build_object('item_id', x.item_id, 'qty', x.qty - x.qty_received, 'condition', x.condition)), '[]')
      into v_short from public.transfer_lines x where x.transfer_id = p_id and x.qty_received < x.qty;
    v_loss := public.holder_for('loss', null, null);
    v_short_id := public._new_transfer('correction', t.from_holder, v_loss, null, p_id, t.chain_id, 'confirmed', null,
                                       'نقص تلقائي عند الاستلام ' || t.doc_no, v_short, null, false);
  end if;

  if v_status in ('partial', 'rejected') then
    v_text := case v_status when 'partial' then 'استلام جزئي' else 'رفض استلام' end || ' · ' || t.doc_no;
    foreach r in array coalesce((select array_agg(x) from public._alert_recipients(p_id) x), '{}'::uuid[]) loop
      perform public._notify(r, 'urgent', 'transfer_' || v_status, v_text, p_note, '/tasks');
      perform public._task('incident', r, 'transfers', p_id, v_text,
                           public._holder_label(t.from_holder) || ' ← ' || public._holder_label(t.to_holder) || ' · ' || p_note);
    end loop;
    if t.created_by is not null then
      perform public._notify(t.created_by, 'urgent', 'transfer_' || v_status, v_text, p_note, '/tasks');
    end if;
  end if;

  -- the receiver now holds goods for the operation: keep a task open until "إنهاء العملية"
  if v_status in ('confirmed', 'partial') then
    select coalesce(h.user_id, t.receiver_user_id) into v_to_user from public.holders h where h.id = t.to_holder
      and h.kind <> 'warehouse';
    if v_to_user is not null and not exists (
         select 1 from public.tasks k where k.type = 'return' and k.status = 'open'
            and k.assignee_id = v_to_user and k.ref_id = t.chain_id) then
      perform public._task('return', v_to_user, 'transfers', t.chain_id, 'عهدة مفتوحة: ' || t.doc_no,
                           'استهلك أو أرجع الفائض ثم اضغط إنهاء العملية');
    end if;
    perform public._notify(coalesce(t.created_by, v_to_user), 'info', 'transfer_confirmed', 'تم تأكيد الاستلام', t.doc_no, '/custody');
  end if;
  return jsonb_build_object('status', v_status, 'doc_no', t.doc_no, 'shortage_id', v_short_id);
end $$;

create or replace function public.cancel_transfer(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare t public.transfers%rowtype;
begin
  select * into t from public.transfers where id = p_id for update;
  if not found or t.status <> 'pending' then raise exception 'NOT_PENDING'; end if;
  if not (public.is_admin() or t.created_by = auth.uid()) then raise exception 'NOT_ALLOWED'; end if;
  update public.transfers set status = 'cancelled' where id = p_id;
  update public.tasks set status = 'cancelled', closed_at = now()
   where ref_table = 'transfers' and ref_id = p_id and status = 'open';
end $$;

-- ---------------------------------------------------------------------------
-- Consumption (consumables only), finishing an operation, simple task completion
-- ---------------------------------------------------------------------------
create or replace function public.consume_goods(p_holder uuid, p_lines jsonb, p_notes text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_doc text;
begin
  if not public.can_act_for_holder(p_holder) then raise exception 'NOT_ALLOWED'; end if;
  if exists (select 1 from jsonb_array_elements(p_lines) x join public.items i on i.id = (x ->> 'item_id')::uuid
              where i.item_class <> 'consumable') then
    raise exception 'ASSET_NOT_CONSUMABLE';
  end if;
  v_id := public._new_transfer('consume', p_holder, null, auth.uid(), null, null, 'confirmed', p_notes, null, p_lines);
  select doc_no into v_doc from public.transfers where id = v_id;
  return jsonb_build_object('id', v_id, 'doc_no', v_doc);
end $$;

create or replace function public.finish_operation(p_task uuid) returns void
language plpgsql security definer set search_path = public as $$
declare k public.tasks%rowtype; v_holders uuid[];
begin
  select * into k from public.tasks where id = p_task for update;
  if not found or k.type <> 'return' or k.status <> 'open' then raise exception 'NOT_FOUND'; end if;
  if not (public.is_admin() or k.assignee_id = auth.uid()) then raise exception 'NOT_ALLOWED'; end if;
  select array_agg(distinct x.to_holder) into v_holders from public.transfers x
   where x.chain_id = k.ref_id and x.status in ('confirmed', 'partial', 'closed') and x.to_holder is not null
     and (x.receiver_user_id = k.assignee_id
          or exists (select 1 from public.holders h where h.id = x.to_holder and h.user_id = k.assignee_id));
  v_holders := coalesce(v_holders, '{}');
  if exists (select 1 from public.transfers x where x.chain_id = k.ref_id and x.status = 'pending'
              and x.from_holder = any (v_holders)) then
    raise exception 'PENDING_OUT';
  end if;
  if exists (select 1 from public.v_stock s join public.items i on i.id = s.item_id
              where s.holder_id = any (v_holders) and s.qty > 0 and i.item_class = 'consumable'
                and s.item_id in (select l.item_id from public.transfer_lines l join public.transfers x on x.id = l.transfer_id
                                   where x.chain_id = k.ref_id)) then
    raise exception 'OPEN_BALANCE';
  end if;
  update public.tasks set status = 'done', closed_at = now() where id = p_task;
  if not exists (select 1 from public.tasks z where z.type = 'return' and z.status = 'open' and z.ref_id = k.ref_id)
     and not exists (select 1 from public.transfers x where x.chain_id = k.ref_id and x.status = 'pending') then
    update public.transfers set status = 'closed', closed_at = now()
     where id = k.ref_id and status in ('confirmed', 'partial');
  end if;
end $$;

create or replace function public.complete_task(p_task uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update public.tasks set status = 'done', closed_at = now()
   where id = p_task and status = 'open' and type = 'incident' and (assignee_id = auth.uid() or public.is_admin());
  if not found then raise exception 'NOT_FOUND'; end if;
end $$;

-- ---------------------------------------------------------------------------
-- Admin: correction movement and custody transfer (reason required, confirmed at once)
-- ---------------------------------------------------------------------------
create or replace function public.admin_correct(p_holder uuid, p_item uuid, p_cond text, p_delta numeric, p_reason text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_doc text; v_line jsonb;
begin
  if not public.is_admin() then raise exception 'NOT_ALLOWED'; end if;
  if coalesce(btrim(p_reason), '') = '' then raise exception 'REASON_REQUIRED'; end if;
  if p_delta is null or p_delta = 0 then raise exception 'INVALID_QTY'; end if;
  v_line := jsonb_build_array(jsonb_build_object('item_id', p_item, 'qty', abs(p_delta), 'condition', p_cond));
  if p_delta > 0 then
    v_id := public._new_transfer('correction', null, p_holder, auth.uid(), null, null, 'confirmed', null, p_reason, v_line);
  else
    v_id := public._new_transfer('correction', p_holder, null, auth.uid(), null, null, 'confirmed', null, p_reason, v_line);
  end if;
  select doc_no into v_doc from public.transfers where id = v_id;
  return jsonb_build_object('id', v_id, 'doc_no', v_doc);
end $$;

create or replace function public.custody_move(p_from uuid, p_to uuid, p_lines jsonb, p_reason text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_doc text;
begin
  if not (public.is_admin() or public.has_perm('custody.edit')) then raise exception 'NOT_ALLOWED'; end if;
  if coalesce(btrim(p_reason), '') = '' then raise exception 'REASON_REQUIRED'; end if;
  if p_from = p_to then raise exception 'SAME_HOLDER'; end if;
  v_id := public._new_transfer('custody_move', p_from, p_to, auth.uid(), null, null, 'confirmed', null, p_reason, p_lines);
  select doc_no into v_doc from public.transfers where id = v_id;
  return jsonb_build_object('id', v_id, 'doc_no', v_doc);
end $$;

-- ---------------------------------------------------------------------------
-- Lists for the screens
-- ---------------------------------------------------------------------------
create or replace function public.allowed_receivers()
returns table (kind text, ref uuid, project_id uuid, label text, sub text)
language sql stable security definer set search_path = public as $$
  select * from (
    -- drivers: no project; everyone else once per project
    select 'user'::text, u.id, null::uuid, u.full_name, r.name_ar
      from public.users u join public.roles r on r.id = u.role_id
     where u.is_active and r.key in ('driver', 'driver_secondary') and u.id <> auth.uid()
    union all
    select 'user', u.id, up.project_id, u.full_name, r.name_ar || ' · ' || p.name
      from public.users u join public.roles r on r.id = u.role_id
      join public.user_projects up on up.user_id = u.id join public.projects p on p.id = up.project_id
     where u.is_active and r.key not in ('driver', 'driver_secondary') and r.kind <> 'admin' and u.id <> auth.uid()
    union all
    select 'party', e.id, e.project_id, e.name, 'مقاول' || coalesce(' · ' || p.name, '')
      from public.external_parties e left join public.projects p on p.id = e.project_id
     where e.kind = 'contractor' and e.active
    union all
    select 'apartment', a.id, b.project_id, 'شقة ' || a.number::text, p.name || ' · ' || b.name
      from public.apartments a join public.floors f on f.id = a.floor_id
      join public.buildings b on b.id = f.building_id join public.projects p on p.id = b.project_id
    union all
    select 'warehouse', w.id, null::uuid, w.name, 'مستودع' from public.warehouses w
  ) x(kind, ref, project_id, label, sub)
  where public.can_receive_for(x.kind, x.ref, x.project_id)
$$;

create or replace function public.project_confirmers(p_project uuid) returns table (id uuid, full_name text, role_name text)
language sql stable security definer set search_path = public as $$
  select distinct u.id, u.full_name, r.name_ar
    from public.users u join public.roles r on r.id = u.role_id
   where u.is_active and (
        (r.key in ('engineer', 'site_supervisor', 'project_manager')
         and exists (select 1 from public.user_projects up where up.user_id = u.id and up.project_id = p_project))
     or u.id = (select manager_id from public.projects where id = p_project))
$$;

-- Everything the receipt needs, with the access rule of can_see_holder (+ the people involved)
create or replace function public.transfer_receipt(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare t public.transfers%rowtype;
begin
  select * into t from public.transfers where id = p_id;
  if not found then return null; end if;
  if not (public.is_admin() or t.created_by = auth.uid() or t.receiver_user_id = auth.uid()
          or (t.from_holder is not null and public.can_see_holder(t.from_holder))
          or (t.to_holder is not null and public.can_see_holder(t.to_holder))) then
    return null;
  end if;
  return jsonb_build_object(
    'doc_no', t.doc_no, 'type', t.type, 'status', t.status, 'at', coalesce(t.confirmed_at, t.sent_at),
    'from', coalesce(public._holder_label(t.from_holder), (select name from public.external_parties where id = t.source_party_id)),
    'to', public._holder_label(t.to_holder),
    'to_role', (select case h.kind when 'user' then (select r.name_ar from public.users u join public.roles r on r.id = u.role_id where u.id = h.user_id)
                                   when 'party' then 'مقاول' when 'warehouse' then 'مستودع' when 'apartment' then 'شقة' else '' end
                  from public.holders h where h.id = t.to_holder),
    'project', (select p.name from public.holders h join public.projects p on p.id = h.project_id
                 where h.id in (t.to_holder, t.from_holder) limit 1),
    'lines', (select coalesce(jsonb_agg(jsonb_build_object('name', i.name, 'qty', coalesce(l.qty_received, l.qty),
                                                            'unit', u.name, 'condition', l.condition) order by l.created_at), '[]')
                from public.transfer_lines l join public.items i on i.id = l.item_id join public.units u on u.id = l.unit_id
               where l.transfer_id = t.id and coalesce(l.qty_received, l.qty) > 0));
end $$;

-- ---------------------------------------------------------------------------
-- RLS, grants, Realtime
-- ---------------------------------------------------------------------------
alter table public.tasks enable row level security;
alter table public.notifications enable row level security;
create trigger tasks_updated_at before update on public.tasks for each row execute function public.set_updated_at();
create trigger tasks_audit after insert or update or delete on public.tasks for each row execute function public.audit_row();

create policy tasks_read on public.tasks for select to authenticated
  using (assignee_id = auth.uid() or public.is_admin() or public.in_my_team(assignee_id));
create policy notifications_read on public.notifications for select to authenticated using (user_id = auth.uid());
create policy notifications_mark on public.notifications for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- a pending transfer is visible to its creator and its receiver (they are not holders' owners for apartments)
drop policy transfers_read on public.transfers;
create policy transfers_read on public.transfers for select to authenticated
  using ((from_holder is not null and public.can_see_holder(from_holder))
      or (to_holder is not null and public.can_see_holder(to_holder))
      or (status = 'pending' and (receiver_user_id = auth.uid() or created_by = auth.uid())));

grant select on public.tasks, public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;
grant all on public.tasks, public.notifications to service_role;

revoke execute on function public._new_transfer(text, uuid, uuid, uuid, uuid, uuid, text, text, text, jsonb, uuid, boolean),
  public._notify(uuid, text, text, text, text, text),
  public._task(text, uuid, text, uuid, text, text, numeric),
  public._handover_late_hours(), public._alert_recipients(uuid), public._holder_label(uuid)
  from public, anon, authenticated;
revoke execute on function public.is_project_staff(), public.can_act_for_holder(uuid), public.available_qty(uuid, uuid, text),
  public.can_receive_for(text, uuid, uuid), public.receive_goods(uuid, uuid, jsonb, text),
  public.create_transfer(text, uuid, text, uuid, uuid, uuid, uuid, jsonb, text),
  public.respond_transfer(uuid, text, jsonb, text, text), public.cancel_transfer(uuid),
  public.consume_goods(uuid, jsonb, text), public.finish_operation(uuid), public.complete_task(uuid),
  public.admin_correct(uuid, uuid, text, numeric, text), public.custody_move(uuid, uuid, jsonb, text),
  public.allowed_receivers(), public.project_confirmers(uuid), public.transfer_receipt(uuid)
  from public, anon;
grant execute on function public.is_project_staff(), public.can_act_for_holder(uuid), public.can_receive_for(text, uuid, uuid),
  public.receive_goods(uuid, uuid, jsonb, text),
  public.create_transfer(text, uuid, text, uuid, uuid, uuid, uuid, jsonb, text),
  public.respond_transfer(uuid, text, jsonb, text, text), public.cancel_transfer(uuid),
  public.consume_goods(uuid, jsonb, text), public.finish_operation(uuid), public.complete_task(uuid),
  public.admin_correct(uuid, uuid, text, numeric, text), public.custody_move(uuid, uuid, jsonb, text),
  public.allowed_receivers(), public.project_confirmers(uuid), public.transfer_receipt(uuid)
  to authenticated;
revoke execute on function public.available_qty(uuid, uuid, text) from authenticated;
grant execute on all functions in schema public to service_role;

do $$
declare t text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach t in array array['tasks', 'notifications'] loop
      if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime'
                      and schemaname = 'public' and tablename = t) then
        execute format('alter publication supabase_realtime add table public.%I', t);
      end if;
    end loop;
  end if;
end $$;

-- Photos of shortages / rejections (private; uploaded and signed by the server)
insert into storage.buckets (id, name, public) values ('transfer-photos', 'transfer-photos', false)
on conflict (id) do nothing;

update public.app_meta set value = '3', updated_at = now() where key = 'schema_phase';
