-- V3 R1-C hardening (security review of 0028): every warehouse-scoped path uses the SAME gate, and delivering into a
-- warehouse never falls back to a confirmer chosen by the caller.

-- Legacy keeper_id of every warehouse is also one of its keepers; wh_confirmer falls back to keeper_id.
insert into public.warehouse_keepers (warehouse_id, user_id)
select w.id, w.keeper_id from public.warehouses w where w.keeper_id is not null
on conflict do nothing;

create or replace function public.wh_confirmer(p_wh uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select coalesce(
    (select k.user_id from public.warehouse_keepers k join public.users u on u.id = k.user_id
      where k.warehouse_id = p_wh and u.is_active
      order by (k.user_id = (select w.keeper_id from public.warehouses w where w.id = p_wh)) desc nulls last, k.created_at limit 1),
    (select w.keeper_id from public.warehouses w join public.users u on u.id = w.keeper_id where w.id = p_wh and u.is_active))
$$;

do $$
declare d text; n text;
begin
  -- create_transfer: a warehouse receiver is confirmed by the warehouse's keeper only (no caller-supplied confirmer)
  select pg_get_functiondef('public.create_transfer(text, uuid, text, uuid, uuid, uuid, uuid, jsonb, text, uuid)'::regprocedure) into d;
  n := replace(d, 'coalesce(public.wh_confirmer(p_to_ref), p_confirmer)', 'public.wh_confirmer(p_to_ref)');
  if n = d then raise exception 'create_transfer: confirmer fallback not found'; end if;
  execute n;

  -- issue_request: from a warehouse I am responsible for
  select pg_get_functiondef('public.issue_request(uuid, uuid)'::regprocedure) into d;
  n := replace(d, 'if not (public.is_admin() or public.has_perm(''warehouse.edit'')) then raise exception ''NOT_ALLOWED''; end if;',
                  'if not public.can_edit_wh_holder(p_from) then raise exception ''NOT_ALLOWED''; end if;');
  if n = d then raise exception 'issue_request: gate not found'; end if;
  execute n;

  -- correct_balance: admin, or the keeper of THAT warehouse (never someone else's custody)
  select pg_get_functiondef('public.correct_balance(uuid, uuid, text, numeric, text)'::regprocedure) into d;
  n := replace(d, 'if not (public.is_admin() or public.has_perm(''warehouse.edit'')) then raise exception ''NOT_ALLOWED''; end if;',
                  'if not (public.is_admin() or public.can_edit_wh_holder(p_holder)) then raise exception ''NOT_ALLOWED''; end if;');
  if n = d then raise exception 'correct_balance: gate not found'; end if;
  execute n;
end $$;
