-- V2 batch B: item groups, more units, over-balance setting, proof photo, external receive, items awaiting review,
-- merge, balance correction. Balances stay derived from confirmed movements (nothing here writes a balance).

-- Units -----------------------------------------------------------------------------------------
insert into public.units (name, aliases, allow_decimal, sort) values
  ('كرتونة',      array['كرتون', 'كرتونه'],  false, 50),
  ('ربع كرتونة',  array['ربع كرتون'],        false, 60),
  ('نص كرتونة',   array['نصف كرتونة', 'نص كرتون'], false, 70),
  ('ربطة',        array['ربطه', 'بالربطة'],  false, 80),
  ('لفة',         array['لفه', 'بالفة'],     false, 90),
  ('طقم',         array['بالطقم'],           false, 100)
on conflict (name) do nothing;

-- Groups ----------------------------------------------------------------------------------------
create table public.item_groups (
  id         uuid primary key default gen_random_uuid(),
  name       text not null unique check (length(trim(name)) > 0),
  sort       int not null default 100,
  active     boolean not null default true,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid()
);
alter table public.item_groups enable row level security;
create policy item_groups_read on public.item_groups for select to authenticated using (true);
create policy item_groups_write on public.item_groups for all to authenticated
  using (public.can_edit_catalog()) with check (public.can_edit_catalog());
create trigger item_groups_audit after insert or update or delete on public.item_groups
  for each row execute function public.audit_row();
grant select on public.item_groups to authenticated;
grant all on public.item_groups to service_role;

alter table public.items
  add column group_id uuid references public.item_groups(id) on delete set null,
  add column review_status text not null default 'approved' check (review_status in ('approved', 'pending')),
  add column proposed_by uuid references public.users(id) on delete set null;
create index items_group_idx on public.items (group_id);

insert into public.item_groups (name, sort)
select distinct category, 100 from public.items where category is not null and btrim(category) <> ''
on conflict (name) do nothing;
update public.items i set group_id = g.id from public.item_groups g where g.name = i.category and i.group_id is null;

-- Settings: block delivery above the recorded balance (default OFF: warn only) ----------------------
insert into public.settings (key, value) values ('custody', '{"block_over_balance": false}'::jsonb)
on conflict (key) do nothing;

alter table public.transfers add column proof_path text;

-- _new_transfer: the balance check runs only when the admin turned the block ON ------------------------
create or replace function public._new_transfer(
  p_type text, p_from uuid, p_to uuid, p_confirmer uuid, p_parent uuid, p_chain uuid, p_status text,
  p_notes text, p_reason text, p_lines jsonb, p_source_party uuid default null, p_check boolean default true
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_id uuid; v_prefix text; e jsonb; v_item record; v_qty numeric; v_cond text; v_block boolean;
begin
  if p_lines is null or jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) = 0 then
    raise exception 'NO_LINES';
  end if;
  v_block := coalesce((select (value ->> 'block_over_balance')::boolean from public.settings where key = 'custody'), false);
  if p_check and v_block and p_from is not null then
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

-- helper: tell every active admin
create or replace function public._notify_admins(p_sev text, p_kind text, p_title text, p_body text, p_link text) returns void
language plpgsql security definer set search_path = public as $$
declare a uuid;
begin
  for a in select u.id from public.users u join public.roles r on r.id = u.role_id where r.kind = 'admin' and u.is_active loop
    perform public._notify(a, p_sev, p_kind, p_title, p_body, p_link);
  end loop;
end $$;

-- A new item typed on the spot: exists at once, marked "awaiting admin review" --------------------------
create or replace function public.create_pending_item(p_name text, p_unit uuid, p_class text default 'consumable') returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_name text := regexp_replace(btrim(coalesce(p_name, '')), '\s+', ' ', 'g'); v_who text;
begin
  if auth.uid() is null then raise exception 'NOT_ALLOWED'; end if;
  if v_name = '' then raise exception 'NAME_REQUIRED'; end if;
  if p_class not in ('consumable', 'asset', 'tool') then raise exception 'BAD_CLASS'; end if;
  select i.id into v_id from public.items i where i.normalized_name = public.normalize_name(v_name);
  if found then return v_id; end if;
  if not exists (select 1 from public.units where id = p_unit) then raise exception 'NOT_FOUND'; end if;
  insert into public.items (name, unit_id, item_class, source, review_status, proposed_by)
  values (v_name, p_unit, p_class, 'manual', 'pending', auth.uid()) returning id into v_id;
  select full_name into v_who from public.users where id = auth.uid();
  perform public._notify_admins('info', 'item_review', 'مادة جديدة بانتظار المراجعة', v_name || ' - أضافها ' || coalesce(v_who, ''), '/items?review=1');
  return v_id;
end $$;

-- "استلمت من جهة خارجية": goods from a supplier/contractor straight into the caller's own custody, no approval ----
create or replace function public.receive_external(p_party uuid, p_lines jsonb, p_notes text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_to uuid; v_id uuid; v_doc text; v_who text; v_party text;
begin
  if auth.uid() is null then raise exception 'NOT_ALLOWED'; end if;
  select name into v_party from public.external_parties where id = p_party;
  if not found then raise exception 'NOT_FOUND'; end if;
  v_to := public.holder_for('user', auth.uid(), null);
  v_id := public._new_transfer('receive_in', null, v_to, auth.uid(), null, null, 'confirmed', p_notes, 'استلام من جهة خارجية', p_lines, p_party, false);
  select doc_no into v_doc from public.transfers where id = v_id;
  select full_name into v_who from public.users where id = auth.uid();
  perform public._notify_admins('info', 'external_receive', 'استلام من جهة خارجية', coalesce(v_who, '') || ' استلم من ' || v_party || ' (' || v_doc || ')', '/history');
  return jsonb_build_object('id', v_id, 'doc_no', v_doc);
end $$;

-- Admin review: approve (optionally rename) or merge into another item (balances and history move with it) ----------
create or replace function public.approve_item(p_id uuid, p_name text default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'FORBIDDEN'; end if;
  update public.items set review_status = 'approved', name = coalesce(nullif(btrim(p_name), ''), name) where id = p_id;
  if not found then raise exception 'NOT_FOUND'; end if;
end $$;

create or replace function public.merge_items(p_from uuid, p_into uuid) returns void
language plpgsql security definer set search_path = public as $$
declare a public.items%rowtype; b public.items%rowtype;
begin
  if not public.is_admin() then raise exception 'FORBIDDEN'; end if;
  if p_from = p_into then raise exception 'SAME_ITEM'; end if;
  select * into a from public.items where id = p_from;
  select * into b from public.items where id = p_into;
  if a.id is null or b.id is null then raise exception 'NOT_FOUND'; end if;
  if a.unit_id <> b.unit_id then raise exception 'UNIT_MISMATCH'; end if;
  perform set_config('app.audit_reason', 'دمج مادة ' || a.name || ' في ' || b.name, true);
  update public.transfer_lines set item_id = p_into where item_id = p_from;
  update public.material_request_lines set item_id = p_into where item_id = p_from;
  delete from public.consumption_rules r where r.item_id = p_from
    and exists (select 1 from public.consumption_rules x where x.item_id = p_into and x.scope = r.scope
                and x.apartment_type_id is not distinct from r.apartment_type_id and x.project_id is not distinct from r.project_id);
  update public.consumption_rules set item_id = p_into where item_id = p_from;
  update public.tools set item_id = p_into where item_id = p_from;
  delete from public.unit_conversions where item_id = p_from;
  delete from public.items where id = p_from;
end $$;

-- Balance correction: a new confirmed movement with a reason (the old ones are never edited) ------------------------
create or replace function public.correct_balance(p_holder uuid, p_item uuid, p_cond text, p_new_qty numeric, p_reason text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_cur numeric; v_delta numeric; v_id uuid;
begin
  if not (public.is_admin() or public.has_perm('warehouse.edit')) then raise exception 'NOT_ALLOWED'; end if;
  if coalesce(btrim(p_reason), '') = '' then raise exception 'REASON_REQUIRED'; end if;
  if p_new_qty is null or p_new_qty < 0 then raise exception 'INVALID_QTY'; end if;
  select coalesce(sum(qty), 0) into v_cur from public.v_stock where holder_id = p_holder and item_id = p_item and condition = p_cond;
  v_delta := p_new_qty - v_cur;
  if v_delta = 0 then raise exception 'NO_CHANGE'; end if;
  perform set_config('app.audit_reason', p_reason, true);
  if v_delta > 0 then
    v_id := public._new_transfer('correction', null, p_holder, auth.uid(), null, null, 'confirmed', null, p_reason,
      jsonb_build_array(jsonb_build_object('item_id', p_item, 'condition', p_cond, 'qty', v_delta)), null, false);
  else
    v_id := public._new_transfer('correction', p_holder, null, auth.uid(), null, null, 'confirmed', null, p_reason,
      jsonb_build_array(jsonb_build_object('item_id', p_item, 'condition', p_cond, 'qty', -v_delta)), null, false);
  end if;
  return jsonb_build_object('id', v_id, 'delta', v_delta);
end $$;

revoke execute on function public.create_pending_item(text, uuid, text), public.receive_external(uuid, jsonb, text),
  public.approve_item(uuid, text), public.merge_items(uuid, uuid), public.correct_balance(uuid, uuid, text, numeric, text),
  public._notify_admins(text, text, text, text, text) from public, anon;
grant execute on function public.create_pending_item(text, uuid, text), public.receive_external(uuid, jsonb, text),
  public.approve_item(uuid, text), public.merge_items(uuid, uuid), public.correct_balance(uuid, uuid, text, numeric, text)
  to authenticated;
