-- chain_context also returns the origin's kind + ref (matches the receivers list: warehouse id, user id …).
create or replace function public.chain_context(p_chain uuid) returns jsonb
language sql stable security invoker set search_path = public as $$
  select jsonb_build_object(
           'origin_holder', t.from_holder,
           'origin_kind', h.kind,
           'origin_ref', coalesce(h.user_id, h.party_id, h.warehouse_id, h.apartment_id, h.floor_id),
           'origin_label', public._holder_label(t.from_holder),
           'requester', coalesce(r.requested_by, t.created_by))
    from public.transfers t
    left join public.holders h on h.id = t.from_holder
    left join public.material_requests r on r.id = t.material_request_id
   where t.chain_id = p_chain and t.parent_id is null and t.type in ('issue', 'opening', 'receive_in')
   order by t.created_at limit 1
$$;
