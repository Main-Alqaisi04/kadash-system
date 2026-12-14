-- Phase 4: incident reports (damaged / lost goods, shortages and rejections found at receipt).
-- Writes only through the functions below. Closing an incident with a stock effect posts a normal movement.

create table public.incidents (
  id              uuid primary key default gen_random_uuid(),
  doc_no          text not null unique,
  kind            text not null check (kind in ('damaged', 'lost', 'shortage', 'rejected')),
  item_id         uuid references public.items(id) on delete restrict,
  qty             numeric(14,3) check (qty > 0),
  shape           text,
  size            text,
  occurred_on     date not null default current_date,
  reason          text,
  comment         text,
  photo_path      text,
  transfer_id     uuid references public.transfers(id) on delete restrict,
  reporter_id     uuid references public.users(id) on delete set null,
  reporter_name   text,
  status          text not null default 'open' check (status in ('open', 'investigating', 'closed')),
  resolution      text check (resolution in ('written_off', 'found', 'no_action')),
  resolution_note text,
  resolved_by     uuid references public.users(id) on delete set null,
  resolved_at     timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  created_by      uuid default auth.uid()
);
create index incidents_status_idx on public.incidents (status, created_at desc);
create index incidents_transfer_idx on public.incidents (transfer_id);

alter table public.incidents enable row level security;
create trigger incidents_updated_at before update on public.incidents for each row execute function public.set_updated_at();
create trigger incidents_audit after insert or update or delete on public.incidents for each row execute function public.audit_row();

-- Admin, the reporter, the reporter's managers, or anyone who has a task on the incident / its transfer.
create or replace function public.can_see_incident(p_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_admin() or exists (
    select 1 from public.incidents i where i.id = p_id and (
         i.reporter_id = auth.uid()
      or (i.reporter_id is not null and public.in_my_team(i.reporter_id))
      or exists (select 1 from public.tasks k
                  where k.assignee_id = auth.uid() and k.type = 'incident'
                    and ((k.ref_table = 'incidents' and k.ref_id = i.id)
                      or (k.ref_table = 'transfers' and k.ref_id = i.transfer_id)))))
$$;

create policy incidents_read on public.incidents for select to authenticated using (public.can_see_incident(id));
grant select on public.incidents to authenticated;
grant all on public.incidents to service_role;

-- Admins, the reporter's managers and the managers of the reporter's projects.
create or replace function public._incident_recipients(p_reporter uuid) returns setof uuid
language sql stable security definer set search_path = public as $$
  select distinct x from (
    select u.id as x from public.users u join public.roles r on r.id = u.role_id where r.kind = 'admin' and u.is_active
    union select rl.manager_id from public.reporting_lines rl where rl.user_id = p_reporter
    union select p.manager_id from public.user_projects up join public.projects p on p.id = up.project_id where up.user_id = p_reporter
  ) a where x is not null and x <> coalesce(p_reporter, '00000000-0000-0000-0000-000000000000'::uuid)
$$;

-- ---------------------------------------------------------------------------
-- Quick report: damaged / lost
-- ---------------------------------------------------------------------------
create or replace function public.create_incident(
  p_kind text, p_item uuid, p_qty numeric, p_shape text, p_size text, p_occurred date,
  p_reason text, p_comment text, p_photo text
) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_id uuid; v_doc text; v_item text; v_name text; r uuid; v_title text;
  v_photo_required boolean := coalesce((select (value ->> 'photo_required')::boolean from public.settings where key = 'incidents'), true);
begin
  if auth.uid() is null or not exists (select 1 from public.users where id = auth.uid() and is_active) then raise exception 'NOT_ALLOWED'; end if;
  if p_kind not in ('damaged', 'lost') then raise exception 'INVALID_KIND'; end if;
  select name into v_item from public.items where id = p_item;
  if v_item is null then raise exception 'ITEM_NOT_FOUND'; end if;
  if p_qty is null or p_qty <= 0 then raise exception 'INVALID_QTY'; end if;
  if v_photo_required and coalesce(p_photo, '') = '' then raise exception 'PHOTO_REQUIRED'; end if;
  if coalesce(btrim(p_reason), '') = '' then raise exception 'REASON_REQUIRED'; end if;
  select full_name into v_name from public.users where id = auth.uid();

  insert into public.incidents (doc_no, kind, item_id, qty, shape, size, occurred_on, reason, comment, photo_path, reporter_id, reporter_name)
  values (public.next_doc_no('INC'), p_kind, p_item, p_qty, nullif(btrim(p_shape), ''), nullif(btrim(p_size), ''),
          coalesce(p_occurred, current_date), btrim(p_reason), nullif(btrim(p_comment), ''), nullif(p_photo, ''), auth.uid(), v_name)
  returning id, doc_no into v_id, v_doc;

  v_title := case p_kind when 'damaged' then 'بلاغ تلف: ' else 'بلاغ فقد: ' end || v_item;
  foreach r in array coalesce((select array_agg(x) from public._incident_recipients(auth.uid()) x), '{}'::uuid[]) loop
    perform public._notify(r, 'urgent', 'incident_' || p_kind, v_title, v_name || ' · ' || v_doc, '/reports/' || v_id);
    perform public._task('incident', r, 'incidents', v_id, v_title, v_name || ' · الكمية ' || p_qty::text || ' · ' || btrim(p_reason),
                         (select (value -> 'incident' ->> 'late')::numeric from public.settings where key = 'sla'));
  end loop;
  return jsonb_build_object('id', v_id, 'doc_no', v_doc);
end $$;

create or replace function public.set_incident_status(p_id uuid, p_status text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_status <> 'investigating' then raise exception 'INVALID_STATUS'; end if;
  if not (public.is_admin() or (public.has_perm('reports.approve') and public.can_see_incident(p_id))) then raise exception 'NOT_ALLOWED'; end if;
  update public.incidents set status = 'investigating' where id = p_id and status = 'open';
  if not found then raise exception 'NOT_PENDING'; end if;
end $$;

-- Close with a resolution. Stock effects are normal movements (never edits):
--   shortage + written_off: the missing goods leave "فاقد قيد التحقيق" (correction); + found: they go back to the sender.
--   damaged/lost + written_off: p_holder / p_condition say whose balance loses the goods (correction).
create or replace function public.close_incident(p_id uuid, p_resolution text, p_holder uuid, p_condition text, p_note text)
returns void language plpgsql security definer set search_path = public as $$
declare
  i public.incidents%rowtype; t public.transfers%rowtype; v_loss uuid; v_lines jsonb;
begin
  if not (public.is_admin() or (public.has_perm('reports.approve') and public.can_see_incident(p_id))) then raise exception 'NOT_ALLOWED'; end if;
  select * into i from public.incidents where id = p_id for update;
  if not found or i.status = 'closed' then raise exception 'NOT_PENDING'; end if;
  if p_resolution not in ('written_off', 'found', 'no_action') then raise exception 'INVALID_RESOLUTION'; end if;
  if coalesce(btrim(p_note), '') = '' then raise exception 'NOTE_REQUIRED'; end if;

  if i.kind = 'rejected' and p_resolution <> 'no_action' then raise exception 'INVALID_RESOLUTION'; end if;
  if i.kind = 'shortage' then
    if p_resolution = 'no_action' then raise exception 'INVALID_RESOLUTION'; end if;
    select * into t from public.transfers where id = i.transfer_id;
    select id into v_loss from public.holders where kind = 'loss';
    v_lines := jsonb_build_array(jsonb_build_object('item_id', i.item_id, 'qty', i.qty,
                 'condition', coalesce((select l.condition from public.transfer_lines l where l.transfer_id = t.id and l.item_id = i.item_id limit 1), 'used')));
    if p_resolution = 'written_off' then
      perform public._new_transfer('correction', v_loss, null, auth.uid(), null, t.chain_id, 'confirmed', null,
                                   'شطب فاقد بعد التحقيق ' || i.doc_no || ': ' || btrim(p_note), v_lines);
    else
      perform public._new_transfer('custody_move', v_loss, t.from_holder, auth.uid(), null, t.chain_id, 'confirmed', null,
                                   'عُثر عليه بعد التحقيق ' || i.doc_no || ': ' || btrim(p_note), v_lines);
    end if;
  elsif i.kind in ('damaged', 'lost') and p_resolution = 'written_off' then
    if p_holder is null then raise exception 'HOLDER_REQUIRED'; end if;
    perform public._new_transfer('correction', p_holder, null, auth.uid(), null, null, 'confirmed', null,
      case i.kind when 'damaged' then 'شطب مادة تالفة ' else 'شطب مادة مفقودة ' end || i.doc_no || ': ' || btrim(p_note),
      jsonb_build_array(jsonb_build_object('item_id', i.item_id, 'qty', i.qty, 'condition', coalesce(p_condition, 'used'))));
  end if;

  update public.incidents set status = 'closed', resolution = p_resolution, resolution_note = btrim(p_note),
         resolved_by = auth.uid(), resolved_at = now() where id = p_id;
  update public.tasks set status = 'done', closed_at = now()
   where type = 'incident' and status = 'open' and ref_table = 'incidents' and ref_id = p_id;
  if i.transfer_id is not null and not exists (select 1 from public.incidents x where x.transfer_id = i.transfer_id and x.status <> 'closed') then
    update public.tasks set status = 'done', closed_at = now()
     where type = 'incident' and status = 'open' and ref_table = 'transfers' and ref_id = i.transfer_id;
  end if;
  if i.reporter_id is not null then
    perform public._notify(i.reporter_id, 'info', 'incident_closed', 'أُغلق بلاغك ' || i.doc_no, btrim(p_note), '/reports/' || p_id);
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Phase 3 respond_transfer, now also opening incident rows for shortages and rejections
-- ---------------------------------------------------------------------------
create or replace function public.respond_transfer(
  p_id uuid, p_decision text, p_lines jsonb default '[]', p_note text default null, p_photo text default null
) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  t public.transfers%rowtype; l record; v_given numeric; v_rec numeric;
  v_all_full boolean := true; v_all_zero boolean := true; v_status text; v_short jsonb := '[]'::jsonb;
  v_short_id uuid; v_loss uuid; v_to_user uuid; r uuid; v_text text; v_reporter text;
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

  if v_status = 'partial' and t.from_holder is not null then
    select coalesce(jsonb_agg(jsonb_build_object('item_id', x.item_id, 'qty', x.qty - x.qty_received, 'condition', x.condition)), '[]')
      into v_short from public.transfer_lines x where x.transfer_id = p_id and x.qty_received < x.qty;
    v_loss := public.holder_for('loss', null, null);
    v_short_id := public._new_transfer('correction', t.from_holder, v_loss, null, p_id, t.chain_id, 'confirmed', null,
                                       'نقص تلقائي عند الاستلام ' || t.doc_no, v_short, null, false);
  end if;

  if v_status in ('partial', 'rejected') then
    select full_name into v_reporter from public.users where id = auth.uid();
    -- the follow-up item: one incident per short line (partial) or one for the whole rejection
    if v_status = 'partial' then
      insert into public.incidents (doc_no, kind, item_id, qty, comment, transfer_id, reporter_id, reporter_name, photo_path, occurred_on)
      select public.next_doc_no('INC'), 'shortage', x.item_id, x.qty - x.qty_received, nullif(p_note, ''), p_id, auth.uid(), v_reporter, p_photo, current_date
        from public.transfer_lines x where x.transfer_id = p_id and x.qty_received < x.qty;
    else
      insert into public.incidents (doc_no, kind, comment, transfer_id, reporter_id, reporter_name, photo_path, occurred_on)
      values (public.next_doc_no('INC'), 'rejected', nullif(p_note, ''), p_id, auth.uid(), v_reporter, p_photo, current_date);
    end if;

    v_text := case v_status when 'partial' then 'استلام جزئي' else 'رفض استلام' end || ' · ' || t.doc_no;
    foreach r in array coalesce((select array_agg(x) from public._alert_recipients(p_id) x), '{}'::uuid[]) loop
      perform public._notify(r, 'urgent', 'transfer_' || v_status, v_text, p_note, '/reports');
      perform public._task('incident', r, 'transfers', p_id, v_text,
                           public._holder_label(t.from_holder) || ' ← ' || public._holder_label(t.to_holder) || ' · ' || p_note);
    end loop;
    if t.created_by is not null then
      perform public._notify(t.created_by, 'urgent', 'transfer_' || v_status, v_text, p_note, '/reports');
    end if;
  end if;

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

-- Backfill: shortages and rejections of Phase 3 that have no incident row yet
insert into public.incidents (doc_no, kind, item_id, qty, comment, transfer_id, reporter_id, reporter_name, occurred_on)
select public.next_doc_no('INC'), 'shortage', l.item_id, l.qty - l.qty_received, t.notes, t.id, coalesce(t.receiver_user_id, t.created_by),
       (select full_name from public.users where id = coalesce(t.receiver_user_id, t.created_by)), coalesce(t.confirmed_at, t.sent_at)::date
  from public.transfers t join public.transfer_lines l on l.transfer_id = t.id
 where t.status = 'partial' and l.qty_received < l.qty
   and not exists (select 1 from public.incidents i where i.transfer_id = t.id);
insert into public.incidents (doc_no, kind, comment, transfer_id, reporter_id, reporter_name, occurred_on)
select public.next_doc_no('INC'), 'rejected', t.notes, t.id, coalesce(t.receiver_user_id, t.created_by),
       (select full_name from public.users where id = coalesce(t.receiver_user_id, t.created_by)), coalesce(t.confirmed_at, t.sent_at)::date
  from public.transfers t
 where t.status = 'rejected' and not exists (select 1 from public.incidents i where i.transfer_id = t.id);

-- ---------------------------------------------------------------------------
-- Grants, Realtime, photo bucket
-- ---------------------------------------------------------------------------
revoke execute on function public.can_see_incident(uuid), public._incident_recipients(uuid),
  public.create_incident(text, uuid, numeric, text, text, date, text, text, text),
  public.set_incident_status(uuid, text), public.close_incident(uuid, text, uuid, text, text),
  public.respond_transfer(uuid, text, jsonb, text, text) from public, anon;
revoke execute on function public._incident_recipients(uuid) from authenticated;
grant execute on function public.can_see_incident(uuid),
  public.create_incident(text, uuid, numeric, text, text, date, text, text, text),
  public.set_incident_status(uuid, text), public.close_incident(uuid, text, uuid, text, text),
  public.respond_transfer(uuid, text, jsonb, text, text) to authenticated;
grant execute on all functions in schema public to service_role;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'incidents') then
    alter publication supabase_realtime add table public.incidents;
  end if;
end $$;

insert into storage.buckets (id, name, public) values ('incident-photos', 'incident-photos', false) on conflict (id) do nothing;
update public.app_meta set value = '4', updated_at = now() where key = 'schema_phase';
