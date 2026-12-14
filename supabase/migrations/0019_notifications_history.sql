-- Phases 8 + 9: push, quiet hours, SLA cron, mandatory approval before closing, History, resend, impersonation.
-- Closed operations are archived (not deleted). Balance-affecting rows are never removed.

-- ---------------------------------------------------------------------------
-- Push + notifications
-- ---------------------------------------------------------------------------
create extension if not exists pg_net;

create table public.push_subscriptions (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.users(id) on delete cascade,
  endpoint    text not null unique,
  p256dh      text not null,
  auth        text not null,
  created_at  timestamptz not null default now()
);
alter table public.push_subscriptions enable row level security;
create policy push_own on public.push_subscriptions for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, delete on public.push_subscriptions to authenticated;
grant all on public.push_subscriptions to service_role;

alter table public.notifications add column if not exists push_due_at timestamptz;
alter table public.notifications add column if not exists pushed_at timestamptz;
alter table public.notifications add column if not exists resent_from uuid references public.notifications(id) on delete set null;
create index if not exists notifications_push_idx on public.notifications (push_due_at) where pushed_at is null and push_due_at is not null;
alter table public.tasks add column if not exists level text not null default 'ok' check (level in ('ok', 'warn', 'late'));

update public.settings set value = value || '{"tz": "Asia/Riyadh"}'::jsonb where key = 'notifications' and not (value ? 'tz');
insert into public.settings (key, value) values ('push', '{"url": ""}'::jsonb) on conflict (key) do nothing;
-- approvals that are not wired to a request flow start switched off; the admin turns them on in الإعدادات
update public.settings set value = jsonb_set(jsonb_set(value, '{ops,incident,required}', 'false'), '{ops,return,required}', 'false')
 where key = 'approvals';

-- Tell the app (Vercel) there is a push to send. No URL set (local work) = nothing happens.
create or replace function public._push_kick(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_url text;
begin
  select value ->> 'url' into v_url from public.settings where key = 'push';
  if coalesce(v_url, '') = '' then return; end if;
  perform net.http_post(url := rtrim(v_url, '/') || '/api/push/send',
                        body := jsonb_build_object('id', p_id),
                        headers := '{"Content-Type": "application/json"}'::jsonb);
exception when others then null;
end $$;

-- Only urgent notifications are pushed. Quiet hours hold them only when "urgent_overrides" is off.
drop function if exists public._notify(uuid, text, text, text, text, text);
create or replace function public._notify(p_user uuid, p_sev text, p_kind text, p_title text, p_body text, p_link text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v jsonb; v_id uuid; v_tz text; v_qf time; v_qt time; v_local time; v_quiet boolean; v_due timestamptz;
begin
  insert into public.notifications (user_id, severity, kind, title, body, link)
  values (p_user, p_sev, p_kind, p_title, p_body, p_link) returning id into v_id;
  if p_sev <> 'urgent' then return v_id; end if;
  v := coalesce((select value from public.settings where key = 'notifications'), '{}'::jsonb);
  v_tz := coalesce(v ->> 'tz', 'Asia/Riyadh');
  v_qf := coalesce(v ->> 'quiet_from', '22:00')::time;
  v_qt := coalesce(v ->> 'quiet_to', '07:00')::time;
  v_local := (now() at time zone v_tz)::time;
  v_quiet := case when v_qf <= v_qt then v_local >= v_qf and v_local < v_qt else v_local >= v_qf or v_local < v_qt end;
  if v_quiet and not coalesce((v ->> 'urgent_overrides')::boolean, true) then
    v_due := (date_trunc('day', now() at time zone v_tz) + v_qt
              + case when v_qf > v_qt and v_local >= v_qf then interval '1 day' else interval '0' end) at time zone v_tz;
  else
    v_due := now();
  end if;
  update public.notifications set push_due_at = v_due where id = v_id;
  if v_due <= now() then perform public._push_kick(v_id); end if;
  return v_id;
end $$;
revoke execute on function public._notify(uuid, text, text, text, text, text), public._push_kick(uuid)
  from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- SLA check every 15 minutes: set the task colour, notify once per level
-- ---------------------------------------------------------------------------
create table public.sla_marks (
  task_id  uuid not null references public.tasks(id) on delete cascade,
  level    text not null,
  at       timestamptz not null default now(),
  primary key (task_id, level)
);
alter table public.sla_marks enable row level security;
grant all on public.sla_marks to service_role;

create or replace function public.sla_check() returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  t public.tasks%rowtype; v_key text; v_warn numeric; v_late numeric; v_age numeric; v_level text;
  v_new boolean; v_warned int := 0; v_overdue int := 0; r uuid;
begin
  for t in select * from public.tasks where status = 'open' loop
    v_key := case t.type when 'receive' then 'handover' when 'deliver' then 'handover' when 'return' then 'custody_open'
                         when 'request' then 'material_request' else t.type end;
    select coalesce((value -> v_key ->> 'warn')::numeric, 24), coalesce((value -> v_key ->> 'late')::numeric, 72)
      into v_warn, v_late from public.settings where key = 'sla';
    v_warn := coalesce(v_warn, 24); v_late := coalesce(v_late, 72);
    v_age := extract(epoch from now() - t.created_at) / 3600;
    v_level := case when (t.due_at is not null and t.due_at < now()) or v_age >= v_late then 'late'
                    when v_age >= v_warn then 'warn' else 'ok' end;
    if v_level <> t.level then update public.tasks set level = v_level where id = t.id; end if;
    if v_level = 'ok' then continue; end if;
    insert into public.sla_marks (task_id, level) values (t.id, v_level) on conflict do nothing;
    get diagnostics v_new = row_count;
    if not v_new then continue; end if;
    if v_level = 'warn' then
      perform public._notify(t.assignee_id, 'info', 'sla_warn', 'مهمة معلقة: ' || t.title, 'مضى على هذه المهمة وقت أطول من المعتاد.', '/tasks');
      v_warned := v_warned + 1;
    else
      perform public._notify(t.assignee_id, 'urgent', 'sla_late', 'مهمة متأخرة: ' || t.title, 'تجاوزت المدة المحددة.', '/tasks');
      for r in select rl.manager_id from public.reporting_lines rl where rl.user_id = t.assignee_id
               union select u.id from public.users u join public.roles ro on ro.id = u.role_id where ro.kind = 'admin' and u.is_active loop
        if r <> t.assignee_id then
          perform public._notify(r, 'urgent', 'sla_late', 'مهمة متأخرة: ' || t.title, 'تجاوزت المدة المحددة ولم تُنجز بعد.', '/team');
        end if;
      end loop;
      v_overdue := v_overdue + 1;
    end if;
  end loop;
  -- release held pushes (quiet hours ended)
  if exists (select 1 from public.notifications where pushed_at is null and push_due_at <= now()) then
    perform public._push_kick(null);
  end if;
  return jsonb_build_object('warned', v_warned, 'overdue', v_overdue);
end $$;
revoke execute on function public.sla_check() from public, anon, authenticated;

do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'sla-check';
    perform cron.schedule('sla-check', '*/15 * * * *', 'select public.sla_check()');
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Archive date when an operation closes
-- ---------------------------------------------------------------------------
alter table public.incidents add column if not exists archived_at timestamptz;
alter table public.maintenance_tickets add column if not exists archived_at timestamptz;
alter table public.material_requests add column if not exists archived_at timestamptz;

create or replace function public._set_archived() returns trigger
language plpgsql as $$
begin
  if new.status = 'closed' and new.archived_at is null then new.archived_at := now(); end if;
  return new;
end $$;
do $$ declare t text; begin
  foreach t in array array['transfers', 'incidents', 'maintenance_tickets', 'material_requests'] loop
    execute format('create trigger %I before update on public.%I for each row execute function public._set_archived()', t || '_archived', t);
  end loop;
end $$;
update public.incidents set archived_at = coalesce(resolved_at, updated_at) where status = 'closed' and archived_at is null;
update public.maintenance_tickets set archived_at = updated_at where status = 'closed' and archived_at is null;
update public.material_requests set archived_at = coalesce(closed_at, updated_at) where status = 'closed' and archived_at is null;
update public.transfers set archived_at = coalesce(closed_at, updated_at) where status = 'closed' and archived_at is null;

-- ---------------------------------------------------------------------------
-- Mandatory approval before closing (settings approvals.ops.<op>.required)
-- ---------------------------------------------------------------------------
create table public.close_approvals (
  id            uuid primary key default gen_random_uuid(),
  op            text not null check (op in ('return', 'incident', 'maintenance')),
  ref_table     text not null,
  ref_id        uuid not null,
  ref_label     text,
  payload       jsonb not null default '{}'::jsonb,
  requested_by  uuid not null references public.users(id) on delete cascade,
  approver_ids  uuid[] not null,
  status        text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  decided_by    uuid references public.users(id) on delete set null,
  decided_at    timestamptz,
  note          text,
  created_at    timestamptz not null default now()
);
create unique index close_approvals_pending_idx on public.close_approvals (ref_table, ref_id) where status = 'pending';
alter table public.close_approvals enable row level security;
create policy close_approvals_read on public.close_approvals for select to authenticated using (
  public.is_admin() or requested_by = auth.uid() or auth.uid() = any (approver_ids) or public.in_my_team(requested_by));
grant select on public.close_approvals to authenticated;
grant all on public.close_approvals to service_role;
create trigger close_approvals_audit after insert or update or delete on public.close_approvals
  for each row execute function public.audit_row();

-- true = the caller may close now; false = an approval request was created instead
create or replace function public._close_gate(p_op text, p_table text, p_id uuid, p_label text, p_payload jsonb)
returns boolean language plpgsql security definer set search_path = public as $$
declare v jsonb; v_ap uuid[]; v_id uuid; a uuid; v_late numeric;
begin
  if public.is_admin() or current_setting('app.close_ok', true) = '1' then return true; end if;
  v := coalesce((select value -> 'ops' -> p_op from public.settings where key = 'approvals'), '{}'::jsonb);
  if not coalesce((v ->> 'required')::boolean, false) then return true; end if;
  if exists (select 1 from public.close_approvals where ref_table = p_table and ref_id = p_id and status = 'pending') then
    raise exception 'APPROVAL_PENDING';
  end if;
  if v ->> 'approver' = 'role' then
    v_ap := array(select u.id from public.users u join public.roles r on r.id = u.role_id where r.key = v ->> 'role_key' and u.is_active);
  elsif v ->> 'approver' = 'manager' then
    v_ap := array(select rl.manager_id from public.reporting_lines rl where rl.user_id = auth.uid());
  end if;
  if coalesce(array_length(v_ap, 1), 0) = 0 then
    v_ap := array(select u.id from public.users u join public.roles r on r.id = u.role_id where r.kind = 'admin' and u.is_active);
  end if;
  insert into public.close_approvals (op, ref_table, ref_id, ref_label, payload, requested_by, approver_ids)
  values (p_op, p_table, p_id, p_label, p_payload, auth.uid(), v_ap) returning id into v_id;
  v_late := coalesce((select (value -> 'approval' ->> 'late')::numeric from public.settings where key = 'sla'), 48);
  foreach a in array v_ap loop
    perform public._task('approval', a, 'close_approvals', v_id, 'اعتماد إغلاق: ' || coalesce(p_label, ''), 'بانتظار اعتمادك قبل الإغلاق.', v_late);
    perform public._notify(a, 'info', 'close_approval', 'بانتظار اعتمادك: ' || coalesce(p_label, ''), null, '/team');
  end loop;
  return false;
end $$;
revoke execute on function public._close_gate(text, text, uuid, text, jsonb) from public, anon, authenticated;

alter function public.close_incident(uuid, text, uuid, text, text) rename to _close_incident_raw;
alter function public.close_ticket(uuid) rename to _close_ticket_raw;
alter function public.finish_operation(uuid) rename to _finish_operation_raw;
revoke execute on function public._close_incident_raw(uuid, text, uuid, text, text), public._close_ticket_raw(uuid),
  public._finish_operation_raw(uuid) from public, anon, authenticated;

create or replace function public.close_incident(p_id uuid, p_resolution text, p_holder uuid, p_condition text, p_note text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not (public.is_admin() or (public.has_perm('reports.approve') and public.can_see_incident(p_id))) then raise exception 'NOT_ALLOWED'; end if;
  if coalesce(btrim(p_note), '') = '' then raise exception 'NOTE_REQUIRED'; end if;
  if not exists (select 1 from public.incidents where id = p_id and status <> 'closed') then raise exception 'NOT_PENDING'; end if;
  if not public._close_gate('incident', 'incidents', p_id, (select doc_no from public.incidents where id = p_id),
       jsonb_build_object('resolution', p_resolution, 'holder', p_holder, 'condition', p_condition, 'note', p_note)) then return; end if;
  perform public._close_incident_raw(p_id, p_resolution, p_holder, p_condition, p_note);
end $$;

create or replace function public.close_ticket(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not (public.is_admin() or public.has_perm('maintenance.edit')) then raise exception 'NOT_ALLOWED'; end if;
  if not exists (select 1 from public.maintenance_tickets where id = p_id and status = 'done') then raise exception 'NOT_PENDING'; end if;
  if not public._close_gate('maintenance', 'maintenance_tickets', p_id, (select ticket_no from public.maintenance_tickets where id = p_id), '{}'::jsonb) then return; end if;
  perform public._close_ticket_raw(p_id);
end $$;

create or replace function public.finish_operation(p_task uuid) returns void
language plpgsql security definer set search_path = public as $$
declare k public.tasks%rowtype;
begin
  select * into k from public.tasks where id = p_task;
  if not found or k.type <> 'return' or k.status <> 'open' then raise exception 'NOT_FOUND'; end if;
  if not (public.is_admin() or k.assignee_id = auth.uid()) then raise exception 'NOT_ALLOWED'; end if;
  if not public._close_gate('return', 'tasks', p_task, (select doc_no from public.transfers where id = k.ref_id), jsonb_build_object('task', p_task)) then return; end if;
  perform public._finish_operation_raw(p_task);
end $$;

-- The approver decides. An approved close runs as the requester (same checks, same audit target); the decision is recorded under the approver.
create or replace function public.decide_close(p_id uuid, p_ok boolean, p_note text default null) returns void
language plpgsql security definer set search_path = public as $$
declare c public.close_approvals%rowtype; v_me uuid := auth.uid(); v_claims text; v_sub text;
begin
  select * into c from public.close_approvals where id = p_id for update;
  if not found or c.status <> 'pending' then raise exception 'NOT_PENDING'; end if;
  if not (public.is_admin() or v_me = any (c.approver_ids)) then raise exception 'NOT_ALLOWED'; end if;
  if not p_ok and coalesce(btrim(p_note), '') = '' then raise exception 'NOTE_REQUIRED'; end if;
  if p_ok then
    v_claims := current_setting('request.jwt.claims', true);
    v_sub := current_setting('request.jwt.claim.sub', true);
    perform set_config('app.close_ok', '1', true);
    perform set_config('request.jwt.claim.sub', c.requested_by::text, true);
    perform set_config('request.jwt.claims', jsonb_build_object('sub', c.requested_by, 'role', 'authenticated')::text, true);
    if c.op = 'incident' then
      perform public._close_incident_raw(c.ref_id, c.payload ->> 'resolution', nullif(c.payload ->> 'holder', '')::uuid,
                                         nullif(c.payload ->> 'condition', ''), c.payload ->> 'note');
    elsif c.op = 'maintenance' then
      perform public._close_ticket_raw(c.ref_id);
    else
      perform public._finish_operation_raw((c.payload ->> 'task')::uuid);
    end if;
    perform set_config('request.jwt.claim.sub', coalesce(v_sub, ''), true);
    perform set_config('request.jwt.claims', coalesce(v_claims, ''), true);
    perform set_config('app.close_ok', '', true);
  end if;
  update public.close_approvals set status = case when p_ok then 'approved' else 'rejected' end,
         decided_by = v_me, decided_at = now(), note = nullif(btrim(p_note), '') where id = p_id;
  update public.tasks set status = 'done', closed_at = now() where ref_table = 'close_approvals' and ref_id = p_id and status = 'open';
  perform public._notify(c.requested_by, case when p_ok then 'info' else 'urgent' end,
    case when p_ok then 'close_approved' else 'close_rejected' end,
    (case when p_ok then 'اعتُمد الإغلاق: ' else 'رُفض الإغلاق: ' end) || coalesce(c.ref_label, ''), nullif(btrim(p_note), ''), '/tasks');
end $$;
grant execute on function public.close_incident(uuid, text, uuid, text, text), public.close_ticket(uuid),
  public.finish_operation(uuid), public.decide_close(uuid, boolean, text) to authenticated;

-- ---------------------------------------------------------------------------
-- History (closed operations) + admin archive flag
-- ---------------------------------------------------------------------------
create table public.history_flags (
  id          uuid primary key default gen_random_uuid(),
  kind        text not null check (kind in ('transfer', 'incident', 'request', 'ticket')),
  ref_id      uuid not null,
  archived_by uuid default auth.uid(),
  created_at  timestamptz not null default now(),
  unique (kind, ref_id)
);
alter table public.history_flags enable row level security;
create policy history_flags_read on public.history_flags for select to authenticated using (true);
grant select on public.history_flags to authenticated;
grant all on public.history_flags to service_role;
create trigger history_flags_audit after insert or update or delete on public.history_flags
  for each row execute function public.audit_row();

create view public.v_history with (security_invoker = true) as
  select 'transfer'::text as kind, t.id, t.doc_no as ref_no, t.type as sub_kind, t.notes as detail,
         coalesce(t.closed_at, t.archived_at) as closed_at, t.archived_at,
         exists (select 1 from public.history_flags f where f.kind = 'transfer' and f.ref_id = t.id) as hidden
    from public.transfers t where t.status = 'closed'
  union all
  select 'incident', i.id, i.doc_no, i.kind, i.comment, coalesce(i.resolved_at, i.archived_at), i.archived_at,
         exists (select 1 from public.history_flags f where f.kind = 'incident' and f.ref_id = i.id)
    from public.incidents i where i.status = 'closed'
  union all
  select 'request', q.id, q.doc_no, q.scope, q.note, coalesce(q.closed_at, q.archived_at), q.archived_at,
         exists (select 1 from public.history_flags f where f.kind = 'request' and f.ref_id = q.id)
    from public.material_requests q where q.status = 'closed'
  union all
  select 'ticket', m.id, m.ticket_no, m.problem_type, m.description, coalesce(m.archived_at, m.updated_at), m.archived_at,
         exists (select 1 from public.history_flags f where f.kind = 'ticket' and f.ref_id = m.id)
    from public.maintenance_tickets m where m.status = 'closed';
grant select on public.v_history to authenticated;

create or replace function public.archive_history(p_kind text, p_id uuid, p_on boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'NOT_ALLOWED'; end if;
  if not exists (select 1 from public.v_history where kind = p_kind and id = p_id) then raise exception 'NOT_FOUND'; end if;
  if p_on then insert into public.history_flags (kind, ref_id) values (p_kind, p_id) on conflict do nothing;
  else delete from public.history_flags where kind = p_kind and ref_id = p_id; end if;
end $$;
grant execute on function public.archive_history(text, uuid, boolean) to authenticated;

-- ---------------------------------------------------------------------------
-- Resend a notification or a task to any user (admin, or tasks.edit inside his team)
-- ---------------------------------------------------------------------------
create or replace function public.resend_notification(p_id uuid, p_user uuid default null) returns void
language plpgsql security definer set search_path = public as $$
declare n public.notifications%rowtype; v_to uuid; v_new uuid;
begin
  if not (public.is_admin() or public.has_perm('tasks.edit')) then raise exception 'NOT_ALLOWED'; end if;
  select * into n from public.notifications where id = p_id;
  if not found then raise exception 'NOT_FOUND'; end if;
  v_to := coalesce(p_user, n.user_id);
  if not public.is_admin() and not (public.in_my_team(v_to) or v_to = auth.uid()) then raise exception 'NOT_ALLOWED'; end if;
  if not public.is_admin() and n.user_id <> auth.uid() and not public.in_my_team(n.user_id) then raise exception 'NOT_ALLOWED'; end if;
  v_new := public._notify(v_to, n.severity, n.kind, n.title, n.body, n.link);
  update public.notifications set resent_from = p_id where id = v_new;
end $$;

create or replace function public.resend_task(p_id uuid, p_user uuid default null) returns void
language plpgsql security definer set search_path = public as $$
declare k public.tasks%rowtype; v_to uuid;
begin
  if not (public.is_admin() or public.has_perm('tasks.edit')) then raise exception 'NOT_ALLOWED'; end if;
  select * into k from public.tasks where id = p_id and status = 'open';
  if not found then raise exception 'NOT_FOUND'; end if;
  v_to := coalesce(p_user, k.assignee_id);
  if not public.is_admin() and not (public.in_my_team(v_to) and public.in_my_team(k.assignee_id)) then raise exception 'NOT_ALLOWED'; end if;
  if v_to <> k.assignee_id then
    insert into public.tasks (type, assignee_id, ref_table, ref_id, title, details, due_at)
    values (k.type, v_to, k.ref_table, k.ref_id, k.title, k.details, k.due_at);
  end if;
  perform public._notify(v_to, 'info', 'task_resent', 'تذكير: ' || k.title, k.details, '/tasks');
end $$;
grant execute on function public.resend_notification(uuid, uuid), public.resend_task(uuid, uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- "الدخول كهذا المستخدم": the app swaps to a real session of the target; the database records who is behind it
-- ---------------------------------------------------------------------------
create table public.impersonations (
  id          uuid primary key default gen_random_uuid(),
  admin_id    uuid not null references public.users(id) on delete cascade,
  target_id   uuid not null references public.users(id) on delete cascade,
  started_at  timestamptz not null default now(),
  ended_at    timestamptz
);
alter table public.impersonations enable row level security;
create policy impersonations_admin on public.impersonations for select to authenticated using (public.is_admin());
grant select on public.impersonations to authenticated;
grant all on public.impersonations to service_role;

create or replace function public.impersonation_start(p_target uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'NOT_ALLOWED'; end if;
  if p_target = auth.uid() then raise exception 'NOT_ALLOWED'; end if;
  if not exists (select 1 from public.users u join public.roles r on r.id = u.role_id where u.id = p_target and u.is_active and r.kind <> 'admin') then
    raise exception 'NOT_ALLOWED';
  end if;
  update public.impersonations set ended_at = now() where admin_id = auth.uid() and ended_at is null;
  insert into public.impersonations (admin_id, target_id) values (auth.uid(), p_target);
  insert into public.audit_log (actor_id, action, table_name, record_id, target_user_id)
  values (auth.uid(), 'impersonate_start', 'users', p_target, p_target);
end $$;

create or replace function public.impersonation_end(p_target uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'NOT_ALLOWED'; end if;
  update public.impersonations set ended_at = now() where admin_id = auth.uid() and target_id = p_target and ended_at is null;
  insert into public.audit_log (actor_id, action, table_name, record_id, target_user_id)
  values (auth.uid(), 'impersonate_end', 'users', p_target, p_target);
end $$;
grant execute on function public.impersonation_start(uuid), public.impersonation_end(uuid) to authenticated;

-- audit_row: same as before, plus the admin behind an impersonated session
create or replace function public.audit_row() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_before jsonb; v_after jsonb; v_id uuid; v_target uuid; v_action text; v_changed int; v_imp uuid;
begin
  if tg_op = 'INSERT' then
    v_after := to_jsonb(new); v_id := new.id;
  elsif tg_op = 'UPDATE' then
    v_before := to_jsonb(old); v_after := to_jsonb(new); v_id := new.id;
    select count(*) into v_changed
      from jsonb_each(v_after) e(k, v)
     where (v_before -> e.k) is distinct from e.v
       and e.k not in ('updated_at', 'failed_login_count', 'last_login_at');
    if v_changed = 0 then return null; end if;
  else
    v_before := to_jsonb(old); v_id := old.id;
  end if;

  v_target := case
    when tg_table_name = 'users' then v_id
    else nullif(coalesce(v_after, v_before) ->> 'user_id', '')::uuid
  end;
  v_action := coalesce(nullif(current_setting('app.audit_action', true), ''), lower(tg_op));
  select i.admin_id into v_imp from public.impersonations i
   where i.target_id = auth.uid() and i.ended_at is null and i.started_at > now() - interval '12 hours'
   order by i.started_at desc limit 1;

  insert into public.audit_log (actor_id, impersonator_id, action, table_name, record_id, target_user_id, before, after, reason)
  values (auth.uid(), v_imp, v_action, tg_table_name, v_id, v_target, v_before, v_after,
          nullif(current_setting('app.audit_reason', true), ''));
  return null;
end $$;

-- ---------------------------------------------------------------------------
-- Realtime for the dashboard strip
-- ---------------------------------------------------------------------------
do $$ declare t text; begin
  foreach t in array array['notifications', 'tasks', 'close_approvals', 'incidents'] loop
    if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
       and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
