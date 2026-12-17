-- R1 fixes (item 62): the technician closes a job with one tap. Photos and the written summary are optional now; the customer
-- signature is taken on the phone (or skipped with a reason). The time is recorded by the system (arrived_at / completed_at).
alter table public.maintenance_tickets add column if not exists signature_path text;
alter table public.maintenance_tickets add column if not exists signature_skip_reason text;

create or replace function public.complete_ticket(p_id uuid, p_summary text, p_materials jsonb default '[]', p_skip_reason text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare t public.maintenance_tickets%rowtype; v_holder uuid; v_tid uuid; r uuid; v_sum text;
begin
  select * into t from public.maintenance_tickets where id = p_id for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if not (public.is_admin() or t.assigned_to = auth.uid()) then raise exception 'NOT_ALLOWED'; end if;
  if t.status <> 'in_progress' then raise exception 'NOT_PENDING'; end if;
  -- the customer signs on the phone, or the technician says why not
  if t.signature_path is null and coalesce(btrim(p_skip_reason), '') = '' then raise exception 'SIGNATURE_REQUIRED'; end if;
  v_sum := coalesce(nullif(btrim(p_summary), ''), 'تمت الصيانة');
  if p_materials is not null and jsonb_typeof(p_materials) = 'array' and jsonb_array_length(p_materials) > 0 then
    if exists (select 1 from jsonb_array_elements(p_materials) x join public.items i on i.id = (x ->> 'item_id')::uuid where i.item_class <> 'consumable') then
      raise exception 'ASSET_NOT_CONSUMABLE';
    end if;
    v_holder := public.holder_for('user', coalesce(t.assigned_to, auth.uid()), null);
    v_tid := public._new_transfer('consume', v_holder, null, auth.uid(), null, null, 'confirmed', 'صيانة ' || t.ticket_no, null, p_materials);
    update public.transfers set ticket_id = p_id where id = v_tid;
  end if;
  update public.maintenance_tickets set status = 'done', completed_at = now(), work_summary = v_sum,
         signature_skip_reason = case when signature_path is null then btrim(p_skip_reason) else null end where id = p_id;
  update public.tasks set status = 'done', closed_at = now()
   where ref_table = 'maintenance_tickets' and ref_id = p_id and type = 'maintenance' and status = 'open';
  perform public._ticket_event(p_id, 'done', v_sum);
  foreach r in array coalesce((select array_agg(x) from public._maintenance_recipients() x), '{}'::uuid[]) loop
    perform public._notify(r, 'info', 'ticket_done', 'تمت الصيانة ' || t.ticket_no, t.problem_type || ' — أرسل رابط التقييم للزبون', '/maintenance/' || p_id);
  end loop;
  return jsonb_build_object('ticket_no', t.ticket_no);
end $$;
drop function if exists public.complete_ticket(uuid, text, jsonb);
revoke execute on function public.complete_ticket(uuid, text, jsonb, text) from public, anon;
grant execute on function public.complete_ticket(uuid, text, jsonb, text) to authenticated, service_role;
