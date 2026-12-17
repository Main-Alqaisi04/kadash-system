-- Item types are عدة (tool) and مواد (consumable) since 0052: the opening import must create new items as 'tool', not the retired 'asset'.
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
      insert into public.items (name, unit_id, item_class, source) values (r.name, v_unit, 'tool', 'opening');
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
