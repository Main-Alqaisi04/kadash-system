-- Round 2 (item 7): براءة ذمة. A person who holds custody (or has a delivery in transit) cannot be deactivated.
-- person_clearance() lists what he holds, move_all_custody() hands all of it to another person through normal confirmed
-- ledger movements (type custody_move, same project), then the deactivation is allowed.

-- what a person holds: one row per (holder, item, condition) with a quantity
create or replace function public._user_stock(p_user uuid)
returns table (holder_id uuid, project_id uuid, item_id uuid, condition text, qty numeric)
language sql stable security definer set search_path = public as $$
  select s.holder_id, h.project_id, s.item_id, s.condition, s.qty
    from public.v_stock s join public.holders h on h.id = s.holder_id
   where h.kind = 'user' and h.user_id = p_user and s.qty <> 0
$$;

create or replace function public._user_pending(p_user uuid) returns setof uuid
language sql stable security definer set search_path = public as $$
  select t.id from public.transfers t
   where t.status = 'pending'
     and (t.from_holder in (select id from public.holders where kind = 'user' and user_id = p_user)
       or t.to_holder in (select id from public.holders where kind = 'user' and user_id = p_user))
$$;

create or replace function public.person_clearance(p_user uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not (public.is_admin() or public.has_perm('custody.edit')) then raise exception 'NOT_ALLOWED'; end if;
  return jsonb_build_object(
    'holdings', coalesce((
      select jsonb_agg(jsonb_build_object('holder_id', s.holder_id, 'project_id', s.project_id, 'project', p.name,
                                           'item_id', i.id, 'item', i.name, 'unit', un.name, 'condition', s.condition, 'qty', s.qty)
                       order by p.name nulls first, i.name)
        from public._user_stock(p_user) s join public.items i on i.id = s.item_id join public.units un on un.id = i.unit_id
        left join public.projects p on p.id = s.project_id), '[]'::jsonb),
    'pending', coalesce((
      select jsonb_agg(jsonb_build_object('id', t.id, 'doc_no', t.doc_no, 'type', t.type,
                                           'from', public._holder_label(t.from_holder), 'to', public._holder_label(t.to_holder)))
        from public.transfers t where t.id in (select public._user_pending(p_user))), '[]'::jsonb),
    'keeper_of', coalesce((select jsonb_agg(distinct w.name) from public.warehouses w
                            where w.keeper_id = p_user or w.id in (select warehouse_id from public.warehouse_keepers where user_id = p_user)), '[]'::jsonb),
    'manager_of', coalesce((select jsonb_agg(p.name order by p.name) from public.projects p where p.manager_id = p_user), '[]'::jsonb)
  );
end $$;

create or replace function public.move_all_custody(p_from uuid, p_to uuid, p_reason text default 'براءة ذمة') returns jsonb
language plpgsql security definer set search_path = public as $$
declare h record; v_lines jsonb; v_docs int := 0; v_n int := 0;
begin
  if not (public.is_admin() or public.has_perm('custody.edit')) then raise exception 'NOT_ALLOWED'; end if;
  if p_from = p_to then raise exception 'SAME_HOLDER'; end if;
  if not exists (select 1 from public.users where id = p_to and is_active and status = 'active') then raise exception 'NOT_ALLOWED_RECEIVER'; end if;
  if exists (select 1 from public._user_pending(p_from)) then raise exception 'HAS_PENDING_TRANSFERS'; end if;
  for h in select distinct s.holder_id, s.project_id from public._user_stock(p_from) s where s.qty > 0 loop
    select jsonb_agg(jsonb_build_object('item_id', s.item_id, 'qty', s.qty, 'condition', s.condition)) into v_lines
      from public._user_stock(p_from) s where s.holder_id = h.holder_id and s.qty > 0;
    perform public.custody_move(h.holder_id, public.holder_for('user', p_to, h.project_id), v_lines, coalesce(nullif(btrim(p_reason), ''), 'براءة ذمة'));
    v_docs := v_docs + 1;
    v_n := v_n + jsonb_array_length(v_lines);
  end loop;
  return jsonb_build_object('docs', v_docs, 'lines', v_n);
end $$;

-- the database refuses to deactivate a holder (the screen is only the friendly way)
create or replace function public.guard_deactivate_holder() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.is_active and not new.is_active then
    if exists (select 1 from public._user_stock(old.id)) then
      raise exception 'HAS_CUSTODY' using hint = 'عنده عهدة: انقلها لشخص آخر أولاً (براءة ذمة)';
    end if;
    if exists (select 1 from public._user_pending(old.id)) then
      raise exception 'HAS_PENDING_TRANSFERS' using hint = 'عنده تسليم في الطريق';
    end if;
  end if;
  return new;
end $$;
create trigger users_guard_deactivate before update of is_active on public.users
  for each row execute function public.guard_deactivate_holder();

revoke execute on function public._user_stock(uuid), public._user_pending(uuid) from public, anon, authenticated;
revoke execute on function public.person_clearance(uuid), public.move_all_custody(uuid, uuid, text) from public, anon;
grant execute on function public.person_clearance(uuid), public.move_all_custody(uuid, uuid, text) to authenticated;
grant execute on all functions in schema public to service_role;
