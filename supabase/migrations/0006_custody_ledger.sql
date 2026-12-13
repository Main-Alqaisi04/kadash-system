-- Phase 2: the custody ledger (moved from Phase 3, decision 58) and opening balances (رصيد افتتاحي).
-- Balances are never typed: they come from confirmed movements only (CLAUDE.md).

-- ---------------------------------------------------------------------------
-- Holders: "who + where" (decision 57). The same person in two projects is two holders.
-- ---------------------------------------------------------------------------
create table public.holders (
  id            uuid primary key default gen_random_uuid(),
  kind          text not null check (kind in ('warehouse', 'user', 'party', 'apartment', 'floor', 'loss')),
  warehouse_id  uuid references public.warehouses(id) on delete restrict,
  user_id       uuid references public.users(id) on delete restrict,
  party_id      uuid references public.external_parties(id) on delete restrict,
  apartment_id  uuid references public.apartments(id) on delete restrict,
  floor_id      uuid references public.floors(id) on delete restrict,
  project_id    uuid references public.projects(id) on delete restrict,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  created_by    uuid default auth.uid(),
  check (
    (kind = 'warehouse' and warehouse_id is not null) or
    (kind = 'user'      and user_id      is not null) or
    (kind = 'party'     and party_id     is not null) or
    (kind = 'apartment' and apartment_id is not null) or
    (kind = 'floor'     and floor_id     is not null) or
    (kind = 'loss')
  )
);
create unique index holders_uq on public.holders (
  kind,
  coalesce(warehouse_id, user_id, party_id, apartment_id, floor_id, '00000000-0000-0000-0000-000000000000'::uuid),
  coalesce(project_id, '00000000-0000-0000-0000-000000000000'::uuid)
);

-- One row per imported file. The same file cannot be imported twice while its import is active (decision 60).
create table public.opening_imports (
  id              uuid primary key default gen_random_uuid(),
  file_name       text not null,
  file_hash       text not null,
  as_of_date      date not null,
  items_created   int not null default 0,
  holders_count   int not null default 0,
  lines_count     int not null default 0,
  reversed_at     timestamptz,
  reversed_by     uuid references public.users(id),
  reverse_reason  text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  created_by      uuid default auth.uid()
);
create unique index opening_imports_active_hash on public.opening_imports (file_hash) where reversed_at is null;

create table public.transfers (
  id                  uuid primary key default gen_random_uuid(),
  doc_no              text not null unique,
  type                text not null check (type in ('receive_in', 'issue', 'handover', 'return', 'consume',
                                                    'correction', 'custody_move', 'opening')),
  from_holder         uuid references public.holders(id) on delete restrict,
  to_holder           uuid references public.holders(id) on delete restrict,
  receiver_user_id    uuid references public.users(id),
  parent_id           uuid references public.transfers(id),
  chain_id            uuid,
  reverses_id         uuid references public.transfers(id),
  opening_import_id   uuid references public.opening_imports(id),
  status              text not null default 'pending'
                      check (status in ('pending', 'confirmed', 'partial', 'rejected', 'cancelled', 'closed')),
  notes               text,
  reason              text,
  sent_at             timestamptz,
  confirmed_at        timestamptz,
  closed_at           timestamptz,
  archived_at         timestamptz,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  created_by          uuid default auth.uid(),
  check (from_holder is not null or to_holder is not null)
);
create index transfers_from_idx on public.transfers (from_holder);
create index transfers_to_idx on public.transfers (to_holder);

create table public.transfer_lines (
  id            uuid primary key default gen_random_uuid(),
  transfer_id   uuid not null references public.transfers(id) on delete restrict,
  item_id       uuid not null references public.items(id) on delete restrict,
  tool_id       uuid references public.tools(id) on delete restrict,
  unit_id       uuid not null references public.units(id) on delete restrict,
  qty           numeric(14,3) not null check (qty > 0),
  qty_received  numeric(14,3) check (qty_received >= 0),
  condition     text not null check (condition in ('new', 'used', 'damaged', 'lost')),
  line_note     text,
  photo_path    text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  created_by    uuid default auth.uid()
);
create index transfer_lines_transfer_idx on public.transfer_lines (transfer_id);
create index transfer_lines_item_idx on public.transfer_lines (item_id);

-- ---------------------------------------------------------------------------
-- Who may see a holder's custody
-- ---------------------------------------------------------------------------
create or replace function public.can_see_holder(p_holder uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_admin() or exists (
    select 1 from public.holders h
      left join public.projects p on p.id = h.project_id
     where h.id = p_holder and (
           h.user_id = auth.uid()                                                   -- my own custody
        or (h.user_id is not null and public.in_my_team(h.user_id))                 -- my team's custody
        or p.manager_id = auth.uid()                                                -- the project I manage
        or (h.project_id is not null and public.has_perm('custody.view')
            and h.project_id in (select public.my_project_ids()))                   -- my projects
        or (h.kind = 'warehouse' and public.has_perm('warehouse.view'))
     )
  )
$$;

-- Balance per holder, item and condition, from confirmed movements only. security_invoker: RLS applies.
create view public.v_stock with (security_invoker = true) as
select x.holder_id, x.item_id, x.condition, sum(x.q)::numeric(14,3) as qty
  from (
    select t.to_holder as holder_id, l.item_id, l.condition, coalesce(l.qty_received, l.qty) as q
      from public.transfer_lines l join public.transfers t on t.id = l.transfer_id
     where t.status in ('confirmed', 'partial', 'closed') and t.to_holder is not null
    union all
    select t.from_holder, l.item_id, l.condition, -coalesce(l.qty_received, l.qty)
      from public.transfer_lines l join public.transfers t on t.id = l.transfer_id
     where t.status in ('confirmed', 'partial', 'closed') and t.from_holder is not null
  ) x
 group by x.holder_id, x.item_id, x.condition
having sum(x.q) <> 0;

-- ---------------------------------------------------------------------------
-- RLS: read through can_see_holder; writes only through the functions below (and Phase 3 workflows)
-- ---------------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['holders','opening_imports','transfers','transfer_lines'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create trigger %I before update on public.%I for each row execute function public.set_updated_at()',
                   t || '_updated_at', t);
    execute format('create trigger %I after insert or update or delete on public.%I for each row execute function public.audit_row()',
                   t || '_audit', t);
  end loop;
end $$;

create policy holders_read on public.holders for select to authenticated using (public.can_see_holder(id));
create policy transfers_read on public.transfers for select to authenticated
  using ((from_holder is not null and public.can_see_holder(from_holder))
      or (to_holder is not null and public.can_see_holder(to_holder)));
create policy transfer_lines_read on public.transfer_lines for select to authenticated
  using (exists (select 1 from public.transfers t where t.id = transfer_id));  -- the transfers policy decides
create policy opening_imports_read on public.opening_imports for select to authenticated using (public.is_admin());

-- ---------------------------------------------------------------------------
-- Holder lookup / creation
-- ---------------------------------------------------------------------------
create or replace function public.holder_for(
  p_kind text, p_ref uuid, p_project uuid
) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  select h.id into v_id from public.holders h
   where h.kind = p_kind
     and coalesce(h.warehouse_id, h.user_id, h.party_id, h.apartment_id, h.floor_id) is not distinct from p_ref
     and h.project_id is not distinct from p_project;
  if v_id is not null then return v_id; end if;
  insert into public.holders (kind, warehouse_id, user_id, party_id, apartment_id, floor_id, project_id)
  values (p_kind,
          case when p_kind = 'warehouse' then p_ref end,
          case when p_kind = 'user' then p_ref end,
          case when p_kind = 'party' then p_ref end,
          case when p_kind = 'apartment' then p_ref end,
          case when p_kind = 'floor' then p_ref end,
          p_project)
  returning id into v_id;
  return v_id;
end $$;

-- ---------------------------------------------------------------------------
-- Opening balance import (decision 59). One transaction, admin only.
-- payload = {
--   file_name, file_hash, as_of_date,
--   units:   [{ raw, target }]            -- alias raw → existing unit "target"
--   new_units: [{ name, allow_decimal }]
--   holders: [{ key, kind: user|party|warehouse, ref, project_id }]
--   lines:   [{ holder_key, name, unit, qty, condition: new|used }]   -- unit = canonical unit name
-- }
-- ---------------------------------------------------------------------------
create or replace function public.import_opening(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_import    uuid;
  v_items_new int := 0;
  v_lines     int := 0;
  v_holders   int := 0;
  v_date      date := coalesce(nullif(p ->> 'as_of_date', '')::date, current_date);
  v_at        timestamptz;
  r           record;
  h           record;
  v_holder    uuid;
  v_transfer  uuid;
  v_unit      uuid;
  v_item      uuid;
  v_allow     boolean;
begin
  if not public.is_admin() then raise exception 'FORBIDDEN'; end if;
  if coalesce(p ->> 'file_hash', '') = '' then raise exception 'BAD_PAYLOAD'; end if;
  if exists (select 1 from public.opening_imports where file_hash = p ->> 'file_hash' and reversed_at is null) then
    raise exception 'ALREADY_IMPORTED';
  end if;
  v_at := v_date::timestamptz + interval '12 hours';
  perform set_config('app.audit_reason', 'رصيد افتتاحي', true);

  -- Units: new ones, then aliases learned in the review step (decision 61)
  for r in select * from jsonb_to_recordset(coalesce(p -> 'new_units', '[]')) as x(name text, allow_decimal boolean) loop
    insert into public.units (name, allow_decimal) values (trim(r.name), coalesce(r.allow_decimal, false))
    on conflict (name) do nothing;
  end loop;
  for r in select * from jsonb_to_recordset(coalesce(p -> 'units', '[]')) as x(raw text, target text) loop
    update public.units u set aliases = array_append(u.aliases, trim(r.raw))
     where u.name = r.target and trim(r.raw) <> u.name and not (trim(r.raw) = any (u.aliases));
  end loop;

  insert into public.opening_imports (file_name, file_hash, as_of_date)
  values (p ->> 'file_name', p ->> 'file_hash', v_date)
  returning id into v_import;

  -- Items that do not exist yet (matched by normalized name)
  for r in
    select distinct on (public.normalize_name(x.name)) x.name, x.unit
      from jsonb_to_recordset(coalesce(p -> 'lines', '[]')) as x(holder_key text, name text, unit text, qty numeric, condition text)
     order by public.normalize_name(x.name)
  loop
    if not exists (select 1 from public.items i where i.normalized_name = public.normalize_name(r.name)) then
      select u.id into v_unit from public.units u where u.name = r.unit;
      if v_unit is null then raise exception 'UNKNOWN_UNIT' using detail = r.unit; end if;
      insert into public.items (name, unit_id, item_class, source) values (r.name, v_unit, 'asset', 'opening');
      v_items_new := v_items_new + 1;
    end if;
  end loop;

  -- One confirmed opening transfer per holder
  for h in select * from jsonb_to_recordset(coalesce(p -> 'holders', '[]'))
             as x(key text, kind text, ref uuid, project_id uuid) loop
    if not exists (select 1 from jsonb_to_recordset(p -> 'lines') as l(holder_key text) where l.holder_key = h.key) then
      continue;
    end if;
    if h.kind not in ('user', 'party', 'warehouse') then raise exception 'BAD_HOLDER'; end if;
    v_holder := public.holder_for(h.kind, h.ref, h.project_id);
    insert into public.transfers (doc_no, type, to_holder, status, sent_at, confirmed_at, reason, opening_import_id)
    values (public.next_doc_no('OB'), 'opening', v_holder, 'confirmed', v_at, v_at, 'رصيد افتتاحي', v_import)
    returning id into v_transfer;
    v_holders := v_holders + 1;

    for r in
      select public.normalize_name(l.name) as nname, l.condition, sum(l.qty) as qty
        from jsonb_to_recordset(p -> 'lines') as l(holder_key text, name text, unit text, qty numeric, condition text)
       where l.holder_key = h.key and l.qty > 0
       group by 1, 2
    loop
      if r.condition not in ('new', 'used', 'damaged', 'lost') then raise exception 'BAD_CONDITION'; end if;
      select i.id, i.unit_id, u.allow_decimal into v_item, v_unit, v_allow
        from public.items i join public.units u on u.id = i.unit_id where i.normalized_name = r.nname;
      if not v_allow and r.qty <> trunc(r.qty) then
        raise exception 'FRACTION_NOT_ALLOWED' using detail = r.nname;
      end if;
      insert into public.transfer_lines (transfer_id, item_id, unit_id, qty, condition)
      values (v_transfer, v_item, v_unit, r.qty, r.condition);
      v_lines := v_lines + 1;
    end loop;
  end loop;

  update public.opening_imports
     set items_created = v_items_new, holders_count = v_holders, lines_count = v_lines
   where id = v_import;

  return jsonb_build_object('import_id', v_import, 'items_created', v_items_new,
                            'holders', v_holders, 'lines', v_lines);
end $$;

-- Reverse an import with correction movements; the opening transfers themselves are never edited.
create or replace function public.reverse_opening(p_import uuid, p_reason text) returns int
language plpgsql security definer set search_path = public as $$
declare
  imp   public.opening_imports%rowtype;
  t     record;
  v_new uuid;
  v_n   int := 0;
begin
  if not public.is_admin() then raise exception 'FORBIDDEN'; end if;
  if coalesce(trim(p_reason), '') = '' then raise exception 'REASON_REQUIRED'; end if;
  select * into imp from public.opening_imports where id = p_import for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if imp.reversed_at is not null then raise exception 'ALREADY_REVERTED'; end if;
  -- Anything that moved custody of these holders after the import blocks the reversal.
  if exists (
    select 1 from public.transfers x
     where x.opening_import_id is distinct from p_import and x.reverses_id is null
       and x.created_at > imp.created_at
       and (x.from_holder in (select to_holder from public.transfers where opening_import_id = p_import)
         or x.to_holder   in (select to_holder from public.transfers where opening_import_id = p_import))
  ) then
    raise exception 'LATER_MOVEMENTS';
  end if;

  perform set_config('app.audit_reason', p_reason, true);
  for t in select * from public.transfers where opening_import_id = p_import and type = 'opening' loop
    insert into public.transfers (doc_no, type, from_holder, status, sent_at, confirmed_at, reason, reverses_id)
    values (public.next_doc_no('CR'), 'correction', t.to_holder, 'confirmed', now(), now(), p_reason, t.id)
    returning id into v_new;
    insert into public.transfer_lines (transfer_id, item_id, unit_id, qty, condition)
    select v_new, l.item_id, l.unit_id, l.qty, l.condition from public.transfer_lines l where l.transfer_id = t.id;
    v_n := v_n + 1;
  end loop;
  update public.opening_imports
     set reversed_at = now(), reversed_by = auth.uid(), reverse_reason = p_reason
   where id = p_import;
  return v_n;
end $$;

-- ---------------------------------------------------------------------------
-- Grants + Realtime
-- ---------------------------------------------------------------------------
grant select on public.holders, public.opening_imports, public.transfers, public.transfer_lines, public.v_stock
  to authenticated;
grant all on all tables in schema public to service_role;
revoke execute on all functions in schema public from public, anon;
grant execute on function public.can_see_holder(uuid), public.import_opening(jsonb), public.reverse_opening(uuid, text)
  to authenticated;
grant execute on all functions in schema public to service_role;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables
                      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'transfers') then
    alter publication supabase_realtime add table public.transfers;
  end if;
end $$;
