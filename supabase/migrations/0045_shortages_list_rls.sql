-- Security review of 0043: a row must ALSO pass the incidents read rule (can_see_incident), so the list never shows more than the table's RLS.
-- (re-created from 0043) One row per short line with who sent, who received, what and how much.
-- Admin sees all; anyone else only shortages of transfers they can see (sender/receiver side).
create or replace function public.shortages_list(p_status text default null) returns table (
  id uuid, doc_no text, status text, resolution text, qty numeric, item_id uuid, item text, unit text,
  transfer_id uuid, transfer_doc text, sender text, receiver text, sender_user uuid, loss_user text, created_at timestamptz, resolved_at timestamptz, note text)
language sql stable security definer set search_path = public as $$
  select i.id, i.doc_no::text, i.status::text, i.resolution::text, i.qty, i.item_id, it.name::text, u.name::text,
         t.id, t.doc_no::text, public._holder_label(t.from_holder), public._holder_label(t.to_holder),
         (select h.user_id from public.holders h where h.id = t.from_holder),
         (select x.full_name::text from public.users x where x.id = i.loss_user_id), i.created_at, i.resolved_at, i.resolution_note
    from public.incidents i
    join public.transfers t on t.id = i.transfer_id
    left join public.items it on it.id = i.item_id
    left join public.units u on u.id = it.unit_id
   where i.kind = 'shortage'
     and (p_status is null or (p_status = 'open' and i.status <> 'closed') or (p_status = 'closed' and i.status = 'closed'))
     and public.can_see_incident(i.id)
     and (public.is_admin() or t.created_by = auth.uid() or public.can_see_holder(t.from_holder) or public.can_see_holder(t.to_holder))
   order by (i.status = 'closed'), i.created_at desc
   limit 200
$$;
revoke execute on function public.shortages_list(text) from public, anon;
grant execute on function public.shortages_list(text) to authenticated, service_role;
