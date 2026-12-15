-- V3 Round 1 (R1-A): three states for every transfer (بالطريق / مستلمة / ناقصة), shortages stay on the sender
-- until the admin closes them, cancel while in transit, reverse a confirmed transfer, no transit reminders.
-- Stored statuses are unchanged: pending = بالطريق, confirmed = مستلمة, partial = ناقصة (+ rejected, cancelled).

-- The receiver may change the CONDITION of a line (arrived damaged). The sender still loses what he sent
-- (line.condition); the receiver gains what he confirmed (condition_received).
alter table public.transfer_lines add column if not exists condition_received text check (condition_received in ('new', 'used', 'damaged', 'lost'));

create or replace view public.v_stock with (security_invoker = true) as
select x.holder_id, x.item_id, x.condition, sum(x.q)::numeric(14,3) as qty
  from (
    select t.to_holder as holder_id, l.item_id, coalesce(l.condition_received, l.condition) as condition, coalesce(l.qty_received, l.qty) as q
      from public.transfer_lines l join public.transfers t on t.id = l.transfer_id
     where t.status in ('confirmed', 'partial', 'closed') and t.to_holder is not null
    union all
    select t.from_holder, l.item_id, l.condition, -coalesce(l.qty_received, l.qty)
      from public.transfer_lines l join public.transfers t on t.id = l.transfer_id
     where t.status in ('confirmed', 'partial', 'closed') and t.from_holder is not null
  ) x
 group by x.holder_id, x.item_id, x.condition
having sum(x.q) <> 0;

-- Who is blamed when the admin closes a shortage as a loss
alter table public.incidents add column if not exists loss_user_id uuid references public.users(id) on delete set null;
create index if not exists incidents_open_kind_idx on public.incidents (kind, status) where status <> 'closed';

-- ---------------------------------------------------------------------------
-- respond_transfer v3. p_lines: [{line_id, qty_received, condition?}]. The difference STAYS on the sender
-- (no automatic move to a "loss" holder). One shortage incident per short line + an alert to the admins.
-- ---------------------------------------------------------------------------
create or replace function public.respond_transfer(
  p_id uuid, p_decision text, p_lines jsonb default '[]', p_note text default null, p_photo text default null
) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  t public.transfers%rowtype; l record; v_given numeric; v_rec numeric; v_cond text;
  v_all_full boolean := true; v_all_zero boolean := true; v_status text;
  v_to_user uuid; r uuid; v_text text; v_reporter text; v_body text;
begin
  select * into t from public.transfers where id = p_id for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if t.status <> 'pending' then raise exception 'NOT_PENDING'; end if;
  if not (public.is_admin() or t.receiver_user_id = auth.uid()
          or exists (select 1 from public.holders h where h.id = t.to_holder and h.user_id = auth.uid())
          or public.can_edit_wh_holder(t.to_holder)) then
    raise exception 'NOT_ALLOWED';
  end if;
  if p_decision not in ('full', 'partial', 'reject') then raise exception 'INVALID_DECISION'; end if;
  if p_decision = 'reject' and coalesce(btrim(p_note), '') = '' then p_note := 'رُفضت الشحنة'; end if;

  for l in select * from public.transfer_lines where transfer_id = p_id loop
    v_cond := null;
    if p_decision = 'full' then v_rec := l.qty;
    elsif p_decision = 'reject' then v_rec := 0;
    else
      select (x ->> 'qty_received')::numeric, nullif(x ->> 'condition', '') into v_given, v_cond
        from jsonb_array_elements(p_lines) x where (x ->> 'line_id')::uuid = l.id;
      v_rec := least(l.qty, greatest(0, coalesce(v_given, l.qty)));       -- never more than was sent
      if v_cond is not null and v_cond not in ('new', 'used', 'damaged', 'lost') then raise exception 'INVALID_CONDITION'; end if;
      if not exists (select 1 from public.items i join public.units u on u.id = i.unit_id
                      where i.id = l.item_id and (u.allow_decimal or v_rec = trunc(v_rec))) then raise exception 'FRACTION_NOT_ALLOWED'; end if;
    end if;
    if v_rec <> l.qty then v_all_full := false; end if;
    if v_rec <> 0 then v_all_zero := false; end if;
    update public.transfer_lines
       set qty_received = v_rec,
           condition_received = case when v_rec > 0 and v_cond is not null and v_cond <> l.condition then v_cond end,
           line_note = coalesce(nullif(p_note, ''), line_note),
           photo_path = case when v_rec <> l.qty then coalesce(p_photo, photo_path) else photo_path end
     where id = l.id;
  end loop;

  v_status := case when v_all_full then 'confirmed' when v_all_zero then 'rejected' else 'partial' end;
  update public.transfers
     set status = v_status, confirmed_at = now(), notes = coalesce(nullif(p_note, ''), notes)
   where id = p_id;

  update public.tasks set status = 'done', closed_at = now()
   where ref_table = 'transfers' and ref_id = p_id and status = 'open' and type in ('receive', 'deliver');

  if v_status in ('partial', 'rejected') then
    select full_name into v_reporter from public.users where id = auth.uid();
    if v_status = 'partial' then
      insert into public.incidents (doc_no, kind, item_id, qty, comment, transfer_id, reporter_id, reporter_name, photo_path, occurred_on)
      select public.next_doc_no('INC'), 'shortage', x.item_id, x.qty - x.qty_received,
             coalesce(nullif(p_note, ''), 'نقص عند الاستلام'), p_id, auth.uid(), v_reporter, p_photo, current_date
        from public.transfer_lines x where x.transfer_id = p_id and x.qty_received < x.qty;
      select string_agg(i.name || ' ' || trim(trailing '.' from trim(trailing '0' from (x.qty - x.qty_received)::text)), '، ')
        into v_body from public.transfer_lines x join public.items i on i.id = x.item_id
       where x.transfer_id = p_id and x.qty_received < x.qty;
      v_text := 'يوجد مواد ناقصة · ' || t.doc_no;
      v_body := public._holder_label(t.from_holder) || ' ← ' || public._holder_label(t.to_holder) || ' · ' || coalesce(v_body, '');
    else
      insert into public.incidents (doc_no, kind, comment, transfer_id, reporter_id, reporter_name, photo_path, occurred_on)
      values (public.next_doc_no('INC'), 'rejected', nullif(p_note, ''), p_id, auth.uid(), v_reporter, p_photo, current_date);
      v_text := 'رُفضت شحنة · ' || t.doc_no;
      v_body := public._holder_label(t.from_holder) || ' ← ' || public._holder_label(t.to_holder) || ' · ' || coalesce(nullif(p_note, ''), '');
    end if;
    foreach r in array coalesce((select array_agg(x) from public._alert_recipients(p_id) x), '{}'::uuid[]) loop
      perform public._notify(r, 'urgent', case v_status when 'partial' then 'incident_shortage' else 'transfer_rejected' end, v_text, v_body,
                             case v_status when 'partial' then '/shortages' else '/transfers/' || p_id end);
      perform public._task('incident', r, 'transfers', p_id, v_text, v_body);
    end loop;
    if t.created_by is not null and t.created_by <> all (coalesce((select array_agg(x) from public._alert_recipients(p_id) x), '{}'::uuid[])) then
      perform public._notify(t.created_by, 'urgent', case v_status when 'partial' then 'incident_shortage' else 'transfer_rejected' end, v_text, v_body, '/transfers/' || p_id);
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
    perform public._notify(coalesce(t.created_by, v_to_user), 'info', 'transfer_confirmed',
                           case v_status when 'partial' then 'استلم ' || public._holder_label(t.to_holder) || ' ناقصاً' else 'تم تأكيد الاستلام' end,
                           t.doc_no, '/transfers/' || p_id);
  end if;
  return jsonb_build_object('status', v_status, 'doc_no', t.doc_no);
end $$;

-- ---------------------------------------------------------------------------
-- Close a shortage (admin): "انوجدت" = the missing quantity is delivered to the receiver now (a confirmed movement
-- from the sender); "فقدان على فلان" = it leaves the sender's custody as a recorded loss on the chosen person.
-- ---------------------------------------------------------------------------
create or replace function public.close_shortage(p_id uuid, p_resolution text, p_user uuid default null, p_note text default null)
returns void language plpgsql security definer set search_path = public as $$
declare
  i public.incidents%rowtype; t public.transfers%rowtype; v_lines jsonb; v_cond text; v_old boolean; v_who text; v_id uuid;
begin
  if not public.is_admin() then raise exception 'NOT_ALLOWED'; end if;
  select * into i from public.incidents where id = p_id for update;
  if not found or i.kind <> 'shortage' or i.status = 'closed' then raise exception 'NOT_PENDING'; end if;
  if p_resolution not in ('found', 'loss') then raise exception 'INVALID_RESOLUTION'; end if;
  select * into t from public.transfers where id = i.transfer_id;

  -- shortages recorded before V3 were already moved to the "loss" holder: they close the old way
  v_old := exists (select 1 from public.transfers c join public.holders h on h.id = c.to_holder
                    where c.parent_id = t.id and c.type = 'correction' and h.kind = 'loss');
  if v_old then
    perform public._close_incident_raw(p_id, case p_resolution when 'found' then 'found' else 'written_off' end, null, null,
                                       coalesce(nullif(btrim(p_note), ''), case p_resolution when 'found' then 'انوجدت' else 'فقدان' end));
    return;
  end if;

  v_cond := coalesce((select l.condition from public.transfer_lines l where l.transfer_id = t.id and l.item_id = i.item_id limit 1), 'used');
  v_lines := jsonb_build_array(jsonb_build_object('item_id', i.item_id, 'qty', i.qty, 'condition', v_cond));

  if p_resolution = 'found' then
    -- found and delivered: sender -> the original receiver (the receiver's own confirmation is the admin's decision here)
    v_id := public._new_transfer('handover', t.from_holder, t.to_holder, auth.uid(), t.id, t.chain_id, 'confirmed', null,
                                 'انوجدت وسُلّمت: ' || i.doc_no, v_lines, null, false);
  else
    -- loss on a person: the goods leave the sender's custody (where the ledger has them); the person blamed is recorded
    v_id := public._new_transfer('correction', t.from_holder, null, auth.uid(), t.id, t.chain_id, 'confirmed', null,
                                 'فقدان مسجّل على ' || coalesce((select full_name from public.users where id = coalesce(p_user, (select user_id from public.holders where id = t.from_holder))), 'غير محدد') || ' · ' || i.doc_no,
                                 v_lines, null, false);
  end if;

  update public.incidents
     set status = 'closed', resolution = case p_resolution when 'found' then 'found' else 'written_off' end,
         resolution_note = coalesce(nullif(btrim(p_note), ''), case p_resolution when 'found' then 'انوجدت' else 'فقدان' end),
         resolved_by = auth.uid(), resolved_at = now(),
         loss_user_id = case when p_resolution = 'loss' then coalesce(p_user, (select user_id from public.holders where id = t.from_holder)) end
   where id = p_id;
  update public.tasks set status = 'done', closed_at = now()
   where type = 'incident' and status = 'open' and ref_table = 'incidents' and ref_id = p_id;
  if not exists (select 1 from public.incidents x where x.transfer_id = i.transfer_id and x.status <> 'closed') then
    update public.tasks set status = 'done', closed_at = now()
     where type = 'incident' and status = 'open' and ref_table = 'transfers' and ref_id = i.transfer_id;
  end if;

  select full_name into v_who from public.users where id = coalesce(p_user, (select user_id from public.holders where id = t.from_holder));
  if p_resolution = 'found' then
    perform public._notify(h.user_id, 'info', 'transfer_confirmed', 'انوجدت المواد الناقصة', t.doc_no, '/transfers/' || t.id)
       from public.holders h where h.id = t.to_holder and h.user_id is not null;
  else
    perform public._notify(h.user_id, 'info', 'incident_closed', 'سُجّل فقدان مواد ناقصة عليك', t.doc_no, '/transfers/' || t.id)
       from public.holders h where h.id = t.from_holder and h.user_id is not null and h.user_id = coalesce(p_user, h.user_id);
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Cancel while in transit: the sender (or whoever acts for him) or the admin. The receiver is told.
-- ---------------------------------------------------------------------------
create or replace function public.cancel_transfer(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare t public.transfers%rowtype;
begin
  select * into t from public.transfers where id = p_id for update;
  if not found or t.status <> 'pending' then raise exception 'NOT_PENDING'; end if;
  if not (public.is_admin() or t.created_by = auth.uid() or (t.from_holder is not null and public.can_act_for_holder(t.from_holder))
          or public.can_edit_wh_holder(t.from_holder)) then raise exception 'NOT_ALLOWED'; end if;
  update public.transfers set status = 'cancelled' where id = p_id;
  update public.tasks set status = 'cancelled', closed_at = now()
   where ref_table = 'transfers' and ref_id = p_id and status = 'open';
  if t.receiver_user_id is not null and t.receiver_user_id <> auth.uid() then
    perform public._notify(t.receiver_user_id, 'info', 'transfer_cancelled', 'أُلغي تسليم كان بالطريق إليك', t.doc_no, '/transfers/' || p_id);
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Reverse a confirmed transfer (sent to the wrong person): a new confirmed movement back, linked by reverses_id.
-- ---------------------------------------------------------------------------
create or replace function public.reverse_transfer(p_id uuid, p_reason text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare t public.transfers%rowtype; v_lines jsonb; v_id uuid; v_doc text; l record;
begin
  select * into t from public.transfers where id = p_id for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if t.status not in ('confirmed', 'partial') or t.type not in ('issue', 'handover', 'return') or t.from_holder is null or t.to_holder is null then
    raise exception 'NOT_REVERSIBLE';
  end if;
  if exists (select 1 from public.transfers x where x.reverses_id = p_id) then raise exception 'ALREADY_REVERSED'; end if;
  if not (public.is_admin() or t.created_by = auth.uid() or public.can_act_for_holder(t.from_holder)) then raise exception 'NOT_ALLOWED'; end if;
  if coalesce(btrim(p_reason), '') = '' then raise exception 'REASON_REQUIRED'; end if;

  select jsonb_agg(jsonb_build_object('item_id', x.item_id, 'qty', x.qty_received, 'condition', coalesce(x.condition_received, x.condition)))
    into v_lines from public.transfer_lines x where x.transfer_id = p_id and x.qty_received > 0;
  if v_lines is null then raise exception 'NOT_REVERSIBLE'; end if;
  -- the receiver must still hold it (unless the admin decides)
  if not public.is_admin() then
    for l in select * from public.transfer_lines x where x.transfer_id = p_id and x.qty_received > 0 loop
      if public.available_qty(t.to_holder, l.item_id, coalesce(l.condition_received, l.condition)) < l.qty_received then
        raise exception 'INSUFFICIENT_STOCK';
      end if;
    end loop;
  end if;

  v_id := public._new_transfer('custody_move', t.to_holder, t.from_holder, auth.uid(), t.id, t.chain_id, 'confirmed', null,
                               'عكس العملية ' || t.doc_no || ': ' || btrim(p_reason), v_lines, null, false);
  update public.transfers set reverses_id = p_id where id = v_id;
  select doc_no into v_doc from public.transfers where id = v_id;
  perform public._notify(h.user_id, 'info', 'transfer_reversed', 'عُكس تسليم ' || t.doc_no, btrim(p_reason), '/transfers/' || v_id)
     from public.holders h where h.id in (t.to_holder, t.from_holder) and h.user_id is not null and h.user_id <> auth.uid();
  return jsonb_build_object('id', v_id, 'doc_no', v_doc);
end $$;

-- ---------------------------------------------------------------------------
-- No reminders for transfers in transit (R1-A.10): the colour of the task is still computed, nobody is nagged.
-- ---------------------------------------------------------------------------
do $$
declare d text; n text;
begin
  select pg_get_functiondef('public.sla_check()'::regprocedure) into d;
  n := replace(d, '    if v_level = ''ok'' then continue; end if;', '    if v_level = ''ok'' or t.type in (''receive'', ''deliver'') then continue; end if;');
  if n = d then raise exception 'sla_check: anchor not found'; end if;
  execute n;
end $$;

revoke execute on function public.close_shortage(uuid, text, uuid, text), public.reverse_transfer(uuid, text),
  public.respond_transfer(uuid, text, jsonb, text, text), public.cancel_transfer(uuid) from public, anon;
grant execute on function public.close_shortage(uuid, text, uuid, text), public.reverse_transfer(uuid, text),
  public.respond_transfer(uuid, text, jsonb, text, text), public.cancel_transfer(uuid) to authenticated, service_role;
