-- R1 fixes (items 48, 55): where an operation's goods came from (return "to the same place") and who asked for them
-- (the driver's "سلّمت لفلان" is ready with the requester). Read-only, runs with the caller's own rights.
create or replace function public.chain_context(p_chain uuid) returns jsonb
language sql stable security invoker set search_path = public as $$
  select jsonb_build_object(
           'origin_holder', t.from_holder,
           'origin_label', public._holder_label(t.from_holder),
           'requester', coalesce(r.requested_by, t.created_by))
    from public.transfers t
    left join public.material_requests r on r.id = t.material_request_id
   where t.chain_id = p_chain and t.parent_id is null and t.type in ('issue', 'opening', 'receive_in')
   order by t.created_at limit 1
$$;
revoke execute on function public.chain_context(uuid) from public, anon;
grant execute on function public.chain_context(uuid) to authenticated, service_role;
