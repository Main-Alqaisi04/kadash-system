-- Phase 5: consumption controls (green / yellow / red), material requests, approval, final consumption report.
-- Controls apply to consumable items only (decision 62). Writes go through functions; rules are admin-only tables.

-- ---------------------------------------------------------------------------
-- Rules: expected quantity per item × apartment type (or per floor), with the color thresholds in percent
-- ---------------------------------------------------------------------------
create table public.consumption_rules (
  id                uuid primary key default gen_random_uuid(),
  item_id           uuid not null references public.items(id) on delete cascade,
  scope             text not null check (scope in ('apartment', 'floor')),
  apartment_type_id uuid references public.apartment_types(id) on delete cascade,
  project_id        uuid references public.projects(id) on delete cascade,
  expected_qty      numeric(14,3) not null check (expected_qty > 0),
  green_pct         int not null default 100 check (green_pct > 0),
  yellow_pct        int not null default 125,
  notes             text,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  created_by        uuid default auth.uid(),
  check (yellow_pct >= green_pct),
  check ((scope = 'apartment' and apartment_type_id is not null) or (scope = 'floor' and apartment_type_id is null))
);
create unique index consumption_rules_uq on public.consumption_rules (
  item_id, scope,
  coalesce(apartment_type_id, '00000000-0000-0000-0000-000000000000'::uuid),
  coalesce(project_id, '00000000-0000-0000-0000-000000000000'::uuid));

create or replace function public.rules_only_consumables() returns trigger
language plpgsql set search_path = public as $$
begin
  if (select item_class from public.items where id = new.item_id) <> 'consumable' then
    raise exception 'NOT_CONSUMABLE';
  end if;
  return new;
end $$;
create trigger consumption_rules_consumable before insert or update on public.consumption_rules
  for each row execute function public.rules_only_consumables();

-- ---------------------------------------------------------------------------
-- Requests
-- ---------------------------------------------------------------------------
create table public.material_requests (
  id              uuid primary key default gen_random_uuid(),
  doc_no          text not null unique,
  scope           text not null check (scope in ('apartment', 'floor')),
  apartment_id    uuid references public.apartments(id) on delete restrict,
  floor_id        uuid references public.floors(id) on delete restrict,
  project_id      uuid not null references public.projects(id) on delete restrict,
  requested_by    uuid references public.users(id) on delete set null,
  requester_name  text,
  status          text not null default 'pending_approval'
                  check (status in ('pending_approval', 'approved', 'rejected', 'issued', 'in_use', 'closed', 'cancelled')),
  color           text not null default 'none' check (color in ('none', 'green', 'yellow', 'red')),
  note            text,
  decided_by      uuid references public.users(id) on delete set null,
  decided_at      timestamptz,
  decision_note   text,
  closed_at       timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  created_by      uuid default auth.uid(),
  check ((scope = 'apartment' and apartment_id is not null and floor_id is null)
      or (scope = 'floor' and floor_id is not null and apartment_id is null))
);
create index material_requests_status_idx on public.material_requests (status, created_at desc);
create index material_requests_apartment_idx on public.material_requests (apartment_id);

create table public.material_request_lines (
  id                uuid primary key default gen_random_uuid(),
  request_id        uuid not null references public.material_requests(id) on delete cascade,
  item_id           uuid not null references public.items(id) on delete restrict,
  unit_id           uuid not null references public.units(id) on delete restrict,
  qty               numeric(14,3) not null check (qty > 0),
  expected_qty      numeric(14,3),
  cumulative_before numeric(14,3) not null default 0,
  pct               numeric(8,1),
  color             text not null default 'none' check (color in ('none', 'green', 'yellow', 'red')),
  -- filled when the request is closed
  received          numeric(14,3),
  returned_ok       numeric(14,3),
  returned_damaged  numeric(14,3),
  lost              numeric(14,3),
  consumed          numeric(14,3),
  final_pct         numeric(8,1),
  final_color       text check (final_color in ('none', 'green', 'yellow', 'red')),
  outlier           boolean not null default false,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  created_by        uuid default auth.uid()
);
create index material_request_lines_request_idx on public.material_request_lines (request_id);
create index material_request_lines_item_idx on public.material_request_lines (item_id);

alter table public.transfers add column if not exists material_request_id uuid references public.material_requests(id);
create index transfers_request_idx on public.transfers (material_request_id);

-- ---------------------------------------------------------------------------
-- Visibility and helpers
-- ---------------------------------------------------------------------------
create or replace function public.can_see_request(p_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_admin() or exists (
    select 1 from public.material_requests r left join public.projects p on p.id = r.project_id
     where r.id = p_id and (
          r.requested_by = auth.uid()
       or (r.requested_by is not null and public.in_my_team(r.requested_by))
       or p.manager_id = auth.uid()
       or (r.project_id in (select public.my_project_ids()) and public.is_project_staff())
       or (public.has_perm('warehouse.edit') and r.status in ('approved', 'issued', 'in_use', 'closed'))
       or exists (select 1 from public.tasks k where k.assignee_id = auth.uid() and k.ref_table = 'material_requests' and k.ref_id = r.id)))
$$;

create or replace function public._severity(p_color text) returns int
language sql immutable as $$ select case p_color when 'red' then 3 when 'yellow' then 2 when 'green' then 1 else 0 end $$;

create or replace function public._keepers() returns setof uuid
language sql stable security definer set search_path = public as $$
  select distinct u.id from public.users u join public.role_permissions rp on rp.role_id = u.role_id
   where rp.permission_key = 'warehouse.edit' and u.is_active
$$;

create or replace function public._request_approvers(p_requester uuid) returns setof uuid
language plpgsql stable security definer set search_path = public as $$
declare v jsonb := coalesce((select value -> 'material_requests' from public.settings where key = 'approvals'), '{}'::jsonb);
begin
  if v ->> 'approver' = 'role' then
    return query select u.id from public.users u join public.roles r on r.id = u.role_id
                  where r.key = v ->> 'role_key' and u.is_active;
  elsif v ->> 'approver' = 'manager' then
    return query select rl.manager_id from public.reporting_lines rl where rl.user_id = p_requester;
  end if;
  if not found then
    return query select u.id from public.users u join public.roles r on r.id = u.role_id where r.kind = 'admin' and u.is_active;
  end if;
end $$;

-- Color of each requested line: (already requested + this) ÷ expected. No rule = 'none' (no control, no approval).
create or replace function public._request_calc(p_scope text, p_apartment uuid, p_floor uuid, p_lines jsonb, p_exclude uuid default null)
returns table (c_item uuid, c_qty numeric, c_expected numeric, c_cum numeric, c_pct numeric, c_color text)
language plpgsql stable security definer set search_path = public as $$
declare
  v_type uuid; v_project uuid; e record; r public.consumption_rules%rowtype; v_cum numeric; v_cls text;
begin
  if p_scope = 'apartment' then
    select a.apartment_type_id, b.project_id into v_type, v_project
      from public.apartments a join public.floors f on f.id = a.floor_id join public.buildings b on b.id = f.building_id
     where a.id = p_apartment;
  else
    select b.project_id into v_project from public.floors f join public.buildings b on b.id = f.building_id where f.id = p_floor;
  end if;
  if v_project is null then raise exception 'NOT_FOUND'; end if;
  if p_lines is null or jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) = 0 then raise exception 'NO_LINES'; end if;

  for e in select (x ->> 'item_id')::uuid as item, sum((x ->> 'qty')::numeric) as q from jsonb_array_elements(p_lines) x group by 1 loop
    if e.q is null or e.q <= 0 then raise exception 'INVALID_QTY'; end if;
    select i.item_class into v_cls from public.items i where i.id = e.item;
    if v_cls is null then raise exception 'ITEM_NOT_FOUND'; end if;
    if v_cls <> 'consumable' then raise exception 'NOT_CONSUMABLE'; end if;

    r := null;
    select cr.* into r from public.consumption_rules cr
     where cr.item_id = e.item and cr.scope = p_scope and (cr.project_id = v_project or cr.project_id is null)
       and (p_scope = 'floor' or cr.apartment_type_id = v_type)
     order by (cr.project_id is not null) desc limit 1;
    select coalesce(sum(ml.qty), 0) into v_cum
      from public.material_request_lines ml join public.material_requests mr on mr.id = ml.request_id
     where ml.item_id = e.item and mr.status not in ('rejected', 'cancelled') and mr.id is distinct from p_exclude
       and ((p_scope = 'apartment' and mr.apartment_id = p_apartment) or (p_scope = 'floor' and mr.floor_id = p_floor));

    c_item := e.item; c_qty := e.q; c_cum := v_cum;
    if r.id is null then
      c_expected := null; c_pct := null; c_color := 'none';
    else
      c_expected := r.expected_qty;
      c_pct := round((v_cum + e.q) / r.expected_qty * 100, 1);
      c_color := case when c_pct <= r.green_pct then 'green' when c_pct <= r.yellow_pct then 'yellow' else 'red' end;
    end if;
    return next;
  end loop;
end $$;

create or replace function public._request_project(p_scope text, p_apartment uuid, p_floor uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select b.project_id from public.floors f join public.buildings b on b.id = f.building_id
   where f.id = case when p_scope = 'apartment' then (select a.floor_id from public.apartments a where a.id = p_apartment) else p_floor end
$$;

create or replace function public._can_request_for(p_project uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_admin() or (p_project in (select public.my_project_ids()) and public.is_project_staff())
$$;

-- Live indicator while the form is filled (no write)
create or replace function public.preview_request(p_scope text, p_apartment uuid, p_floor uuid, p_lines jsonb) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_project uuid; v_rows jsonb; v_worst text := 'none';
begin
  v_project := public._request_project(p_scope, p_apartment, p_floor);
  if v_project is null or not public._can_request_for(v_project) then raise exception 'NOT_ALLOWED'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('item_id', c_item, 'qty', c_qty, 'expected', c_expected, 'cum_before', c_cum,
                                               'pct', c_pct, 'color', c_color)), '[]'),
         coalesce((array_agg(c_color order by public._severity(c_color) desc))[1], 'none')
    into v_rows, v_worst from public._request_calc(p_scope, p_apartment, p_floor, p_lines);
  return jsonb_build_object('lines', v_rows, 'color', v_worst);
end $$;

-- ---------------------------------------------------------------------------
-- Create / decide / issue
-- ---------------------------------------------------------------------------
create or replace function public.create_request(p_scope text, p_apartment uuid, p_floor uuid, p_lines jsonb, p_note text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_project uuid; v_id uuid; v_doc text; v_worst text := 'none'; v_need boolean; v_status text; v_name text; r uuid;
  v_ap jsonb := coalesce((select value from public.settings where key = 'approvals'), '{}'::jsonb);
  v_required boolean; v_green_auto boolean; v_label text;
begin
  v_project := public._request_project(p_scope, p_apartment, p_floor);
  if v_project is null or not public._can_request_for(v_project) then raise exception 'NOT_ALLOWED'; end if;
  if p_scope = 'apartment' and (p_apartment is null or p_floor is not null) then raise exception 'NOT_FOUND'; end if;
  if p_scope = 'floor' and (p_floor is null or p_apartment is not null) then raise exception 'NOT_FOUND'; end if;
  select full_name into v_name from public.users where id = auth.uid();

  select coalesce((array_agg(c_color order by public._severity(c_color) desc))[1], 'none') into v_worst
    from public._request_calc(p_scope, p_apartment, p_floor, p_lines);
  v_required := coalesce((v_ap -> 'ops' -> 'material_request' ->> 'required')::boolean, true);
  v_green_auto := coalesce((v_ap -> 'material_requests' ->> 'green_auto')::boolean, true);
  v_need := v_required and not (v_green_auto and v_worst in ('green', 'none'));
  v_status := case when v_need then 'pending_approval' else 'approved' end;

  insert into public.material_requests (doc_no, scope, apartment_id, floor_id, project_id, requested_by, requester_name, status, color, note)
  values (public.next_doc_no('MR'), p_scope, p_apartment, p_floor, v_project, auth.uid(), v_name, v_status, v_worst, nullif(btrim(p_note), ''))
  returning id, doc_no into v_id, v_doc;

  insert into public.material_request_lines (request_id, item_id, unit_id, qty, expected_qty, cumulative_before, pct, color)
  select v_id, c.c_item, i.unit_id, c.c_qty, c.c_expected, c.c_cum, c.c_pct, c.c_color
    from public._request_calc(p_scope, p_apartment, p_floor, p_lines, v_id) c join public.items i on i.id = c.c_item;

  v_label := (case p_scope when 'apartment' then 'شقة ' || (select number from public.apartments where id = p_apartment)
                           else 'طابق ' || (select number::text from public.floors where id = p_floor) end)
             || ' · ' || (select name from public.projects where id = v_project);

  if v_need then
    foreach r in array coalesce((select array_agg(x) from public._request_approvers(auth.uid()) x), '{}'::uuid[]) loop
      perform public._task('approval', r, 'material_requests', v_id, 'اعتماد طلب مواد ' || v_doc, v_name || ' · ' || v_label,
                           (select (value -> 'approval' ->> 'late')::numeric from public.settings where key = 'sla'));
      perform public._notify(r, case when v_worst = 'red' then 'urgent' else 'info' end, 'request_approval',
                             'طلب مواد بانتظار اعتمادك ' || v_doc, v_label, '/requests/' || v_id);
    end loop;
  else
    foreach r in array coalesce((select array_agg(x) from public._keepers() x), '{}'::uuid[]) loop
      perform public._task('request', r, 'material_requests', v_id, 'تسليم طلب مواد ' || v_doc, v_label,
                           (select (value -> 'material_request' ->> 'late')::numeric from public.settings where key = 'sla'));
    end loop;
  end if;
  if v_worst = 'red' then
    foreach r in array coalesce((select array_agg(x) from public._incident_recipients(auth.uid()) x), '{}'::uuid[]) loop
      perform public._notify(r, 'urgent', 'request_red', 'طلب مواد بتجاوز كبير (أحمر) ' || v_doc, v_name || ' · ' || v_label, '/requests/' || v_id);
    end loop;
  end if;
  return jsonb_build_object('id', v_id, 'doc_no', v_doc, 'status', v_status, 'color', v_worst);
end $$;

create or replace function public.decide_request(p_id uuid, p_approve boolean, p_note text default null) returns void
language plpgsql security definer set search_path = public as $$
declare q public.material_requests%rowtype; r uuid; v_label text;
begin
  select * into q from public.material_requests where id = p_id for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if q.status <> 'pending_approval' then raise exception 'NOT_PENDING'; end if;
  if not (public.is_admin() or exists (select 1 from public.tasks k where k.assignee_id = auth.uid() and k.type = 'approval'
                                          and k.ref_table = 'material_requests' and k.ref_id = p_id and k.status = 'open')) then
    raise exception 'NOT_ALLOWED';
  end if;
  if not p_approve and coalesce(btrim(p_note), '') = '' then raise exception 'NOTE_REQUIRED'; end if;
  update public.material_requests set status = case when p_approve then 'approved' else 'rejected' end,
         decided_by = auth.uid(), decided_at = now(), decision_note = nullif(btrim(p_note), '') where id = p_id;
  update public.tasks set status = 'done', closed_at = now()
   where ref_table = 'material_requests' and ref_id = p_id and type = 'approval' and status = 'open';
  if q.requested_by is not null then
    perform public._notify(q.requested_by, 'info', 'request_decided',
      case when p_approve then 'تم اعتماد طلبك ' else 'رُفض طلبك ' end || q.doc_no, nullif(btrim(p_note), ''), '/requests/' || p_id);
  end if;
  if p_approve then
    v_label := (case q.scope when 'apartment' then 'شقة ' || (select number from public.apartments where id = q.apartment_id)
                             else 'طابق ' || (select number::text from public.floors where id = q.floor_id) end)
               || ' · ' || (select name from public.projects where id = q.project_id);
    foreach r in array coalesce((select array_agg(x) from public._keepers() x), '{}'::uuid[]) loop
      perform public._task('request', r, 'material_requests', p_id, 'تسليم طلب مواد ' || q.doc_no, v_label,
                           (select (value -> 'material_request' ->> 'late')::numeric from public.settings where key = 'sla'));
    end loop;
  end if;
end $$;

-- The keeper issues an approved request from a warehouse to the apartment/floor; the requester confirms receipt.
create or replace function public.issue_request(p_id uuid, p_from uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare q public.material_requests%rowtype; v_to uuid; v_tid uuid; v_doc text; v_lines jsonb; v_label text;
begin
  if not (public.is_admin() or public.has_perm('warehouse.edit')) then raise exception 'NOT_ALLOWED'; end if;
  select * into q from public.material_requests where id = p_id for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if q.status <> 'approved' then raise exception 'NOT_PENDING'; end if;
  if not exists (select 1 from public.holders h where h.id = p_from and h.kind = 'warehouse') then raise exception 'NOT_ALLOWED'; end if;
  if q.requested_by is null then raise exception 'CONFIRMER_REQUIRED'; end if;
  v_to := public.holder_for(case q.scope when 'apartment' then 'apartment' else 'floor' end,
                            coalesce(q.apartment_id, q.floor_id), q.project_id);
  select jsonb_agg(jsonb_build_object('item_id', l.item_id, 'qty', l.qty, 'condition', 'new')) into v_lines
    from public.material_request_lines l where l.request_id = p_id;
  v_tid := public._new_transfer('issue', p_from, v_to, q.requested_by, null, null, 'pending', 'طلب مواد ' || q.doc_no, null, v_lines);
  update public.transfers set material_request_id = p_id where id = v_tid;
  select doc_no into v_doc from public.transfers where id = v_tid;
  v_label := public._holder_label(v_to);
  perform public._task('receive', q.requested_by, 'transfers', v_tid, 'استلام طلب مواد ' || q.doc_no, v_doc,
                       public._handover_late_hours());
  if auth.uid() <> q.requested_by then
    perform public._task('deliver', auth.uid(), 'transfers', v_tid, 'بانتظار تأكيد ' || coalesce(q.requester_name, v_label), v_doc,
                         public._handover_late_hours());
  end if;
  perform public._notify(q.requested_by, 'info', 'transfer_pending', 'طلبك جاهز للاستلام ' || q.doc_no, v_doc, '/tasks');
  update public.tasks set status = 'done', closed_at = now()
   where ref_table = 'material_requests' and ref_id = p_id and type = 'request' and status = 'open';
  update public.material_requests set status = 'issued' where id = p_id;
  return jsonb_build_object('id', v_tid, 'doc_no', v_doc);
end $$;

-- A confirmed issue puts the request "in use"; a rejected/cancelled one makes it issuable again.
create or replace function public.sync_request_status() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.material_request_id is not null and new.type = 'issue' and new.status is distinct from old.status then
    if new.status in ('confirmed', 'partial') then
      update public.material_requests set status = 'in_use' where id = new.material_request_id and status = 'issued';
    elsif new.status in ('rejected', 'cancelled') then
      update public.material_requests set status = 'approved' where id = new.material_request_id and status = 'issued';
    end if;
  end if;
  return new;
end $$;
create trigger transfers_sync_request after update on public.transfers
  for each row execute function public.sync_request_status();

-- create_transfer gets an optional request link (surplus returns of a request)
drop function public.create_transfer(text, uuid, text, uuid, uuid, uuid, uuid, jsonb, text);
create or replace function public.create_transfer(
  p_type text, p_from uuid, p_to_kind text, p_to_ref uuid, p_to_project uuid, p_confirmer uuid,
  p_chain uuid, p_lines jsonb, p_notes text default null, p_request uuid default null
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
  if p_request is not null and not public.can_see_request(p_request) then raise exception 'NOT_ALLOWED'; end if;
  if not public.can_receive_for(p_to_kind, p_to_ref, p_to_project) then raise exception 'NOT_ALLOWED_RECEIVER'; end if;

  v_to := public.holder_for(p_to_kind, p_to_ref, case when p_to_kind = 'warehouse' then null else p_to_project end);
  if v_to = p_from then raise exception 'SAME_HOLDER'; end if;

  v_confirmer := case p_to_kind
    when 'user' then p_to_ref
    when 'warehouse' then coalesce((select keeper_id from public.warehouses where id = p_to_ref), p_confirmer)
    else p_confirmer end;
  if v_confirmer is null then raise exception 'CONFIRMER_REQUIRED'; end if;
  if not exists (select 1 from public.users where id = v_confirmer and is_active) then raise exception 'CONFIRMER_REQUIRED'; end if;

  if p_chain is not null then
    select x.chain_id, x.id into v_chain, v_parent from public.transfers x
     where x.chain_id = p_chain and x.to_holder = p_from and x.status in ('confirmed', 'partial', 'closed')
     order by x.confirmed_at desc nulls last limit 1;
    v_chain := coalesce(v_chain, p_chain);
  end if;

  v_id := public._new_transfer(p_type, p_from, v_to, v_confirmer, v_parent, v_chain, 'pending', p_notes, null, p_lines);
  if p_request is not null then update public.transfers set material_request_id = p_request where id = v_id; end if;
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
-- Numbers of a request: received, returned, damaged, lost, consumed (SPEC: consumed = received − returned in good condition)
-- ---------------------------------------------------------------------------
create or replace function public._request_numbers(p_id uuid)
returns table (n_item uuid, n_received numeric, n_ret_ok numeric, n_ret_bad numeric, n_lost numeric, n_consumed numeric)
language sql stable security definer set search_path = public as $$
  select l.item_id,
    coalesce((select sum(tl.qty_received) from public.transfer_lines tl join public.transfers t on t.id = tl.transfer_id
               where t.material_request_id = p_id and t.type = 'issue' and t.status in ('confirmed', 'partial', 'closed') and tl.item_id = l.item_id), 0),
    coalesce((select sum(tl.qty_received) from public.transfer_lines tl join public.transfers t on t.id = tl.transfer_id
               where t.material_request_id = p_id and t.type = 'return' and t.status in ('confirmed', 'partial', 'closed')
                 and tl.item_id = l.item_id and tl.condition in ('new', 'used')), 0),
    coalesce((select sum(tl.qty_received) from public.transfer_lines tl join public.transfers t on t.id = tl.transfer_id
               where t.material_request_id = p_id and t.type = 'return' and t.status in ('confirmed', 'partial', 'closed')
                 and tl.item_id = l.item_id and tl.condition = 'damaged'), 0),
    -- lost: shortages parked in "فاقد قيد التحقيق" from this request's transfers + returned lines marked lost
    coalesce((select sum(tl.qty) from public.transfer_lines tl join public.transfers c on c.id = tl.transfer_id
               join public.transfers t on t.id = c.parent_id
               where t.material_request_id = p_id and c.type = 'correction' and tl.item_id = l.item_id), 0)
    + coalesce((select sum(tl.qty_received) from public.transfer_lines tl join public.transfers t on t.id = tl.transfer_id
               where t.material_request_id = p_id and t.type = 'return' and t.status in ('confirmed', 'partial', 'closed')
                 and tl.item_id = l.item_id and tl.condition = 'lost'), 0),
    0::numeric
  from public.material_request_lines l where l.request_id = p_id
$$;

-- live numbers for the detail page (before closing)
create or replace function public.request_numbers(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.can_see_request(p_id) then raise exception 'NOT_ALLOWED'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('item_id', n_item, 'received', n_received, 'returned_ok', n_ret_ok,
            'returned_damaged', n_ret_bad, 'lost', n_lost, 'consumed', greatest(n_received - n_ret_ok, 0)))
          from public._request_numbers(p_id)), '[]');
end $$;

-- ---------------------------------------------------------------------------
-- Close: final consumption, color, similar-apartment comparison, report to admin and managers
-- ---------------------------------------------------------------------------
create or replace function public.close_request(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  q public.material_requests%rowtype; v_holder uuid; l record; n record; s record; v_rule public.consumption_rules%rowtype;
  v_type uuid; v_before numeric; v_consumed numeric; v_pct numeric; v_color text; v_worst text := 'none'; v_out boolean;
  v_left numeric; v_take numeric; v_any_outlier boolean := false; r uuid; v_label text; v_mean numeric; v_sd numeric; v_cnt int; v_total numeric; v_cid uuid;
begin
  select * into q from public.material_requests where id = p_id for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if q.status not in ('issued', 'in_use') then raise exception 'NOT_PENDING'; end if;
  if not (public.is_admin() or q.requested_by = auth.uid()
          or (q.project_id in (select public.my_project_ids()) and public.is_project_staff())) then
    raise exception 'NOT_ALLOWED';
  end if;
  if exists (select 1 from public.transfers t where t.material_request_id = p_id and t.status = 'pending') then
    raise exception 'PENDING_OUT';
  end if;
  v_holder := public.holder_for(case q.scope when 'apartment' then 'apartment' else 'floor' end, coalesce(q.apartment_id, q.floor_id), q.project_id);
  if q.scope = 'apartment' then select a.apartment_type_id into v_type from public.apartments a where a.id = q.apartment_id; end if;

  for l in select * from public.material_request_lines where request_id = p_id loop
    select * into n from public._request_numbers(p_id) x where x.n_item = l.item_id;
    -- whatever is still at the apartment from this request was used up there
    select greatest(n.n_received - n.n_ret_ok - n.n_ret_bad
                    - coalesce((select sum(tl.qty) from public.transfer_lines tl join public.transfers t on t.id = tl.transfer_id
                                 where t.material_request_id = p_id and t.type = 'consume' and tl.item_id = l.item_id), 0), 0) into v_left;
    for s in select condition, qty from public.v_stock where holder_id = v_holder and item_id = l.item_id and qty > 0 order by qty desc loop
      exit when v_left <= 0;
      v_take := least(v_left, s.qty);
      v_cid := public._new_transfer('consume', v_holder, null, auth.uid(), null, null, 'confirmed', 'إغلاق طلب ' || q.doc_no, null,
                jsonb_build_array(jsonb_build_object('item_id', l.item_id, 'qty', v_take, 'condition', s.condition)), null, false);
      update public.transfers set material_request_id = p_id where id = v_cid;
      v_left := v_left - v_take;
    end loop;

    v_consumed := greatest(n.n_received - n.n_ret_ok, 0);
    select coalesce(sum(x.consumed), 0) into v_before
      from public.material_request_lines x join public.material_requests m on m.id = x.request_id
     where x.item_id = l.item_id and m.status = 'closed' and m.id <> p_id
       and ((q.scope = 'apartment' and m.apartment_id = q.apartment_id) or (q.scope = 'floor' and m.floor_id = q.floor_id));
    v_rule := null;
    select cr.* into v_rule from public.consumption_rules cr
     where cr.item_id = l.item_id and cr.scope = q.scope and (cr.project_id = q.project_id or cr.project_id is null)
       and (q.scope = 'floor' or cr.apartment_type_id = v_type)
     order by (cr.project_id is not null) desc limit 1;
    if v_rule.id is null and l.expected_qty is null then
      v_pct := null; v_color := 'none';
    else
      v_pct := round((v_before + v_consumed) / coalesce(v_rule.expected_qty, l.expected_qty) * 100, 1);
      v_color := case when v_pct <= coalesce(v_rule.green_pct, 100) then 'green' when v_pct <= coalesce(v_rule.yellow_pct, 125) then 'yellow' else 'red' end;
    end if;

    -- similar apartments: this apartment's total vs the mean + 2σ of the others of the same type (≥ 3 others)
    v_out := false;
    if q.scope = 'apartment' then
      select count(*), avg(t.total), stddev_samp(t.total) into v_cnt, v_mean, v_sd from (
        select m.apartment_id, sum(x.consumed) as total
          from public.material_request_lines x join public.material_requests m on m.id = x.request_id
          join public.apartments a on a.id = m.apartment_id
         where x.item_id = l.item_id and m.status = 'closed' and m.id <> p_id and m.scope = 'apartment'
               and a.apartment_type_id = v_type and m.apartment_id <> q.apartment_id
         group by m.apartment_id) t;
      v_total := v_before + v_consumed;
      v_out := v_cnt >= 3 and coalesce(v_sd, 0) > 0 and v_total > v_mean + 2 * v_sd;
    end if;
    v_any_outlier := v_any_outlier or v_out;
    if public._severity(v_color) > public._severity(v_worst) then v_worst := v_color; end if;

    update public.material_request_lines
       set received = n.n_received, returned_ok = n.n_ret_ok, returned_damaged = n.n_ret_bad, lost = n.n_lost,
           consumed = v_consumed, final_pct = v_pct, final_color = v_color, outlier = v_out
     where id = l.id;
  end loop;

  update public.material_requests set status = 'closed', closed_at = now() where id = p_id;
  update public.tasks set status = 'done', closed_at = now() where ref_table = 'material_requests' and ref_id = p_id and status = 'open';

  v_label := public._holder_label(v_holder);
  foreach r in array coalesce((select array_agg(x) from public._incident_recipients(coalesce(q.requested_by, auth.uid())) x), '{}'::uuid[]) loop
    perform public._notify(r, case when v_worst = 'red' or v_any_outlier then 'urgent' else 'info' end, 'request_report',
      'تقرير استهلاك ' || q.doc_no || case v_worst when 'red' then ' (أحمر)' when 'yellow' then ' (أصفر)' else '' end
        || case when v_any_outlier then ' · يختلف عن الشقق المتطابقة' else '' end,
      v_label, '/requests/' || p_id);
  end loop;
  return jsonb_build_object('color', v_worst, 'outlier', v_any_outlier);
end $$;

create or replace function public.copy_rules(p_from uuid, p_to uuid, p_overwrite boolean default false) returns int
language plpgsql security definer set search_path = public as $$
declare v_n int;
begin
  if not public.is_admin() then raise exception 'NOT_ALLOWED'; end if;
  if p_from = p_to then raise exception 'SAME_HOLDER'; end if;
  insert into public.consumption_rules (item_id, scope, apartment_type_id, project_id, expected_qty, green_pct, yellow_pct, notes)
  select item_id, scope, p_to, project_id, expected_qty, green_pct, yellow_pct, notes
    from public.consumption_rules where scope = 'apartment' and apartment_type_id = p_from
  on conflict (item_id, scope, coalesce(apartment_type_id, '00000000-0000-0000-0000-000000000000'::uuid),
               coalesce(project_id, '00000000-0000-0000-0000-000000000000'::uuid))
  do update set expected_qty = excluded.expected_qty, green_pct = excluded.green_pct, yellow_pct = excluded.yellow_pct, notes = excluded.notes
      where p_overwrite;
  get diagnostics v_n = row_count;
  return v_n;
end $$;

-- ---------------------------------------------------------------------------
-- RLS, triggers, grants, Realtime
-- ---------------------------------------------------------------------------
alter table public.consumption_rules enable row level security;
alter table public.material_requests enable row level security;
alter table public.material_request_lines enable row level security;
do $$
declare t text;
begin
  foreach t in array array['consumption_rules', 'material_requests', 'material_request_lines'] loop
    execute format('create trigger %I before update on public.%I for each row execute function public.set_updated_at()', t || '_updated_at', t);
    execute format('create trigger %I after insert or update or delete on public.%I for each row execute function public.audit_row()', t || '_audit', t);
  end loop;
end $$;

create policy rules_read on public.consumption_rules for select to authenticated using (true);
create policy rules_write on public.consumption_rules for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy requests_read on public.material_requests for select to authenticated using (public.can_see_request(id));
create policy request_lines_read on public.material_request_lines for select to authenticated using (public.can_see_request(request_id));

grant select on public.consumption_rules, public.material_requests, public.material_request_lines to authenticated;
grant insert, update, delete on public.consumption_rules to authenticated;
grant all on public.consumption_rules, public.material_requests, public.material_request_lines to service_role;

revoke execute on function public._severity(text), public._keepers(), public._request_approvers(uuid),
  public._request_calc(text, uuid, uuid, jsonb, uuid), public._request_project(text, uuid, uuid), public._request_numbers(uuid),
  public._can_request_for(uuid), public.rules_only_consumables(), public.sync_request_status()
  from public, anon, authenticated;
revoke execute on function public.can_see_request(uuid), public.preview_request(text, uuid, uuid, jsonb),
  public.create_request(text, uuid, uuid, jsonb, text), public.decide_request(uuid, boolean, text),
  public.issue_request(uuid, uuid), public.close_request(uuid), public.request_numbers(uuid),
  public.copy_rules(uuid, uuid, boolean), public.create_transfer(text, uuid, text, uuid, uuid, uuid, uuid, jsonb, text, uuid)
  from public, anon;
grant execute on function public.can_see_request(uuid),
  public.preview_request(text, uuid, uuid, jsonb), public.create_request(text, uuid, uuid, jsonb, text),
  public.decide_request(uuid, boolean, text), public.issue_request(uuid, uuid), public.close_request(uuid),
  public.request_numbers(uuid), public.copy_rules(uuid, uuid, boolean),
  public.create_transfer(text, uuid, text, uuid, uuid, uuid, uuid, jsonb, text, uuid) to authenticated;
grant execute on all functions in schema public to service_role;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'material_requests') then
    alter publication supabase_realtime add table public.material_requests;
  end if;
end $$;

update public.app_meta set value = '5', updated_at = now() where key = 'schema_phase';
