-- Lists for the warehouse screens (RLS of transfers still applies: this is a SECURITY INVOKER function)
-- and a custody move that can target a holder that does not exist yet.
create or replace function public.recent_transfers(p_types text[], p_statuses text[], p_limit int default 20)
returns table (id uuid, doc_no text, type text, status text, from_label text, to_label text, source_label text,
               sent_at timestamptz, confirmed_at timestamptz, notes text, lines jsonb)
language sql stable set search_path = public as $$
  select t.id, t.doc_no, t.type, t.status, public._holder_label(t.from_holder), public._holder_label(t.to_holder),
         (select e.name from public.external_parties e where e.id = t.source_party_id),
         t.sent_at, t.confirmed_at, t.notes,
         (select coalesce(jsonb_agg(jsonb_build_object('name', i.name, 'qty', l.qty, 'received', l.qty_received,
                                                        'unit', u.name, 'condition', l.condition) order by l.created_at), '[]')
            from public.transfer_lines l join public.items i on i.id = l.item_id join public.units u on u.id = l.unit_id
           where l.transfer_id = t.id)
    from public.transfers t
   where t.type = any (p_types) and t.status = any (p_statuses)
   order by coalesce(t.confirmed_at, t.sent_at) desc
   limit least(p_limit, 100)
$$;

create or replace function public.custody_move_to(p_from uuid, p_to_kind text, p_to_ref uuid, p_to_project uuid,
                                                  p_lines jsonb, p_reason text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_to uuid;
begin
  if not (public.is_admin() or public.has_perm('custody.edit')) then raise exception 'NOT_ALLOWED'; end if;
  v_to := public.holder_for(p_to_kind, p_to_ref, case when p_to_kind = 'warehouse' then null else p_to_project end);
  return public.custody_move(p_from, v_to, p_lines, p_reason);
end $$;

revoke execute on function public.recent_transfers(text[], text[], int), public.custody_move_to(uuid, text, uuid, uuid, jsonb, text)
  from public, anon;
grant execute on function public.recent_transfers(text[], text[], int), public.custody_move_to(uuid, text, uuid, uuid, jsonb, text),
  public._holder_label(uuid) to authenticated;
grant execute on all functions in schema public to service_role;
