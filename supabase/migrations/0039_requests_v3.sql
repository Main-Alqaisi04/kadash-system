-- V3 R1-D: material request = project → floor (optional) → items. The location may be left empty (scope "project").
-- The keeper opens the request in the normal delivery screen and picks who receives it (a driver, the requester, anyone).

alter table public.material_requests drop constraint if exists material_requests_scope_check;
alter table public.material_requests add constraint material_requests_scope_check check (scope in ('apartment', 'floor', 'project'));

-- Create: a floor delegates to the existing logic (colours, approvals); no location creates a "project" request (no colour rule applies).
create or replace function public.create_request_v3(p_project uuid, p_floor uuid, p_lines jsonb, p_note text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_id uuid; v_doc text; v_name text; r uuid; v_label text;
  v_ap jsonb := coalesce((select value from public.settings where key = 'approvals'), '{}'::jsonb);
  v_required boolean; v_status text;
begin
  if p_floor is not null then
    -- the floor must belong to the chosen project
    if public._request_project('floor', null, p_floor) is distinct from p_project then raise exception 'NOT_FOUND'; end if;
    return public.create_request('floor', null, p_floor, p_lines, p_note);
  end if;
  if p_project is null or not public._can_request_for(p_project) then raise exception 'NOT_ALLOWED'; end if;
  if p_lines is null or jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) = 0 then raise exception 'NO_LINES'; end if;
  select full_name into v_name from public.users where id = auth.uid();
  v_required := coalesce((v_ap -> 'ops' -> 'material_request' ->> 'required')::boolean, false);
  -- without a location there is no colour, so the "green passes without approval" rule applies
  v_status := 'approved';
  insert into public.material_requests (doc_no, scope, apartment_id, floor_id, project_id, requested_by, requester_name, status, color, note)
  values (public.next_doc_no('MR'), 'project', null, null, p_project, auth.uid(), v_name, v_status, 'none', nullif(btrim(p_note), ''))
  returning id, doc_no into v_id, v_doc;
  insert into public.material_request_lines (request_id, item_id, unit_id, qty, expected_qty, cumulative_before, pct, color)
  select v_id, (e ->> 'item_id')::uuid, i.unit_id, (e ->> 'qty')::numeric, null, 0, null, 'none'
    from jsonb_array_elements(p_lines) e join public.items i on i.id = (e ->> 'item_id')::uuid;
  v_label := 'مشروع ' || (select name from public.projects where id = p_project);
  foreach r in array coalesce((select array_agg(x) from public._keepers() x), '{}'::uuid[]) loop
    perform public._task('request', r, 'material_requests', v_id, 'تسليم طلب مواد ' || v_doc, v_label,
                         (select (value -> 'material_request' ->> 'late')::numeric from public.settings where key = 'sla'));
    perform public._notify(r, 'info', 'request_new', 'طلب مواد جديد ' || v_doc, v_name || ' · ' || v_label, '/requests/' || v_id);
  end loop;
  return jsonb_build_object('id', v_id, 'doc_no', v_doc, 'status', v_status, 'color', 'none');
end $$;

-- A delivery linked to an approved request marks it "issued" and closes the keepers' task.
create or replace function public.sync_request_on_link() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.material_request_id is not null and new.material_request_id is distinct from old.material_request_id and new.type = 'issue' then
    update public.material_requests set status = 'issued' where id = new.material_request_id and status = 'approved';
    update public.tasks set status = 'done', closed_at = now()
     where ref_table = 'material_requests' and ref_id = new.material_request_id and type = 'request' and status = 'open';
  end if;
  return new;
end $$;
create trigger transfers_link_request after update of material_request_id on public.transfers
  for each row execute function public.sync_request_on_link();

-- close_request for a request without a location: just close it (no consumption maths without an apartment/floor).
do $$
declare d text; n text;
begin
  select pg_get_functiondef('public.close_request(uuid)'::regprocedure) into d;
  n := replace(d, E'  v_holder := public.holder_for(case q.scope when ''apartment''',
    E'  if q.scope = ''project'' then\n    update public.material_requests set status = ''closed'', closed_at = now() where id = p_id;\n    return jsonb_build_object(''color'', ''none'', ''outlier'', false);\n  end if;\n  v_holder := public.holder_for(case q.scope when ''apartment''');
  if n = d then raise exception 'close_request: anchor not found'; end if;
  execute n;
end $$;

revoke execute on function public.create_request_v3(uuid, uuid, jsonb, text) from public, anon;
grant execute on function public.create_request_v3(uuid, uuid, jsonb, text) to authenticated, service_role;
