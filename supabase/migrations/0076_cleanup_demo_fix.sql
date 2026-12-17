-- Review fixes: the demo wipe also clears site_logs and keeps holders of real staff / apartments / floors / contractors.
create or replace function public.cleanup_demo() returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_users uuid[]; r jsonb;
begin
  if not public.is_admin() then raise exception 'FORBIDDEN'; end if;
  r := public.cleanup_preview('demo', now());
  perform set_config('app.audit_reason', 'حذف بيانات التجربة', true);
  select coalesce(array_agg(u.id), '{}') into v_users from public.users u
   where u.username in (select jsonb_array_elements_text(s.value) from public.settings s where s.key = 'demo_usernames') and u.id <> auth.uid();
  -- the ledger first (incidents / parent / reverse links point at transfers)
  update public.incidents set transfer_id = null where transfer_id is not null;
  update public.transfers set parent_id = null, reverses_id = null where parent_id is not null or reverses_id is not null;
  delete from public.transfer_lines;
  delete from public.transfers;
  delete from public.opening_imports;
  delete from public.close_approvals;
  delete from public.site_logs;
  delete from public.tasks;
  delete from public.notifications;
  delete from public.material_requests;
  delete from public.incidents;
  delete from public.maintenance_tickets;
  delete from public.customer_feedback;
  delete from public.portal_submissions;
  delete from public.evaluation_cycles;
  delete from public.message_recipients;
  delete from public.admin_messages;
  -- only the demo accounts' holders go; apartment, floor, contractor and real staff holders stay
  delete from public.holders where kind = 'user' and user_id = any(v_users);
  delete from public.user_projects where user_id = any(v_users);
  delete from public.users where id = any(v_users);
  delete from auth.users where id = any(v_users);
  insert into public.audit_log (actor_id, action, table_name, reason, after) values (auth.uid(), 'cleanup', 'demo', 'حذف بيانات التجربة', r);
  return r;
end $$;
