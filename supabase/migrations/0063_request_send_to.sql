-- R1 fixes (items 22, 54): a material request goes to the main warehouse by default; the requester can send it to a
-- project warehouse or to a person instead. send_to = the user who must hand the material over (NULL = the keepers).
alter table public.material_requests add column if not exists send_to uuid references public.users(id) on delete set null;

-- every task / notification of a request that has a send_to goes to that person only (works for create and for the decision after approval)
create or replace function public._request_redirect_task() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_to uuid;
begin
  if new.type <> 'request' or new.ref_table <> 'material_requests' or new.ref_id is null then return new; end if;
  select send_to into v_to from public.material_requests where id = new.ref_id;
  if v_to is null then return new; end if;
  if exists (select 1 from public.tasks t where t.ref_table = 'material_requests' and t.ref_id = new.ref_id and t.type = 'request' and t.status = 'open' and t.assignee_id = v_to) then
    return null;
  end if;
  new.assignee_id := v_to;
  return new;
end $$;
drop trigger if exists tasks_request_redirect on public.tasks;
create trigger tasks_request_redirect before insert on public.tasks for each row execute function public._request_redirect_task();

create or replace function public._request_redirect_notification() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_to uuid; v_id uuid;
begin
  if new.kind <> 'request_new' or new.link is null or new.link !~ '^/requests/[0-9a-f-]{36}$' then return new; end if;
  v_id := substring(new.link from 11)::uuid;
  select send_to into v_to from public.material_requests where id = v_id;
  if v_to is null then return new; end if;
  if exists (select 1 from public.notifications n where n.user_id = v_to and n.link = new.link and n.kind = 'request_new') then return null; end if;
  new.user_id := v_to;
  return new;
end $$;
drop trigger if exists notifications_request_redirect on public.notifications;
create trigger notifications_request_redirect before insert on public.notifications for each row execute function public._request_redirect_notification();

-- create the request (project / floor), then remember where it goes. The first task is created inside create_request*, before send_to
-- is known, so the wrapper redirects the already-created open tasks and notifications.
create or replace function public.create_request_to(p_project uuid, p_floor uuid, p_lines jsonb, p_note text, p_send_to uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v jsonb; v_id uuid;
begin
  if p_send_to is not null and not exists (select 1 from public.users where id = p_send_to and is_active) then raise exception 'NOT_FOUND'; end if;
  v := public.create_request_v3(p_project, p_floor, p_lines, p_note);
  v_id := (v ->> 'id')::uuid;
  if p_send_to is not null then
    update public.material_requests set send_to = p_send_to where id = v_id and requested_by = auth.uid();
    -- approved straight away: the keepers were already tasked; keep one task, for the chosen person
    delete from public.tasks where ref_table = 'material_requests' and ref_id = v_id and type = 'request' and status = 'open' and assignee_id <> p_send_to;
    if (v ->> 'status') = 'approved' and not exists (select 1 from public.tasks where ref_table = 'material_requests' and ref_id = v_id and type = 'request' and status = 'open') then
      perform public._task('request', p_send_to, 'material_requests', v_id, 'تسليم طلب مواد ' || (v ->> 'doc_no'), null);
    end if;
    delete from public.notifications where link = '/requests/' || v_id and kind = 'request_new' and user_id <> p_send_to;
    if (v ->> 'status') = 'approved' and not exists (select 1 from public.notifications where link = '/requests/' || v_id and kind = 'request_new' and user_id = p_send_to) then
      perform public._notify(p_send_to, 'info', 'request_new', 'طلب مواد جديد ' || (v ->> 'doc_no'), null, '/requests/' || v_id);
    end if;
  end if;
  return v;
end $$;
revoke execute on function public.create_request_to(uuid, uuid, jsonb, text, uuid) from public, anon;
grant execute on function public.create_request_to(uuid, uuid, jsonb, text, uuid) to authenticated, service_role;
