-- R1 fixes (items 86, 91): admin data cleanup. «أرشفة» (hidden_at) first: hidden from screens and dashboard counters, still stored,
-- restorable. Permanent delete is a second optional step, always after an exact preview. The custody ledger, balances, items and
-- users are NOT deletable here (only the demo wipe, which keeps items, groups, projects, apartments and warehouses).
-- Admin only; every run writes a summary row to the audit log.
-- (hidden_at is NOT archived_at: archived_at is the existing «date the operation was closed» used by the history screen.)
alter table public.customer_feedback   add column if not exists hidden_at timestamptz;
alter table public.maintenance_tickets add column if not exists hidden_at timestamptz;
alter table public.evaluation_cycles   add column if not exists hidden_at timestamptz;
create index if not exists customer_feedback_hidden_idx on public.customer_feedback (hidden_at) where hidden_at is not null;
create index if not exists maintenance_tickets_hidden_idx on public.maintenance_tickets (hidden_at) where hidden_at is not null;
create index if not exists evaluation_cycles_hidden_idx on public.evaluation_cycles (hidden_at) where hidden_at is not null;

-- retention (days) read by the daily cron and editable on the cleanup page; demo accounts removed by «حذف بيانات التجربة»
insert into public.settings (key, value) values
  ('retention', '{"notifications_days": 90, "audit_days": 365}'::jsonb),
  ('demo_usernames', '["admin2","mgr.maint","mgr.projects","mgr.warehouse","mgr.design","keeper","tools","driver","driver2","tech","engineer","special","pm1","pm2","eng2","eng3","sup1","sup2","guard1","guard2","guard3","guard4"]'::jsonb)
on conflict (key) do nothing;

-- which rows a category touches (one place, used by preview, backup and run)
-- p_cat: notifications | audit | shortages | evaluations | ratings | maintenance. p_hidden = the already-hidden (archived) ones.
create or replace function public._cleanup_ids(p_cat text, p_before timestamptz, p_project uuid, p_cycle uuid, p_hidden boolean)
returns table (id uuid) language plpgsql stable security definer set search_path = public as $$
begin
  if p_cat = 'notifications' then
    return query select n.id from public.notifications n where n.read_at is not null and n.created_at < p_before;
  elsif p_cat = 'audit' then
    return query select a.id from public.audit_log a where a.created_at < p_before;
  elsif p_cat = 'shortages' then
    return query select i.id from public.incidents i where i.status = 'closed' and coalesce(i.resolved_at, i.created_at) < p_before;
  elsif p_cat = 'evaluations' then
    return query select c.id from public.evaluation_cycles c where (p_cycle is null or c.id = p_cycle) and c.created_at < p_before and (c.hidden_at is not null) = p_hidden;
  elsif p_cat = 'ratings' then
    return query select f.id from public.customer_feedback f where f.created_at < p_before and (p_project is null or f.project_id = p_project) and (f.hidden_at is not null) = p_hidden;
  elsif p_cat = 'maintenance' then
    return query select t.id from public.maintenance_tickets t where t.status in ('done', 'closed') and t.created_at < p_before and (p_project is null or t.project_id = p_project) and (t.hidden_at is not null) = p_hidden;
  else
    raise exception 'BAD_CATEGORY';
  end if;
end $$;
revoke execute on function public._cleanup_ids(text, timestamptz, uuid, uuid, boolean) from public, anon, authenticated;

create or replace function public.cleanup_preview(p_cat text, p_before timestamptz, p_project uuid default null, p_cycle uuid default null, p_hidden boolean default false)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_n bigint; v_extra jsonb := '{}'::jsonb;
begin
  if not public.is_admin() then raise exception 'FORBIDDEN'; end if;
  if p_cat = 'demo' then
    return jsonb_build_object(
      'transfers', (select count(*) from public.transfers), 'tasks', (select count(*) from public.tasks), 'notifications', (select count(*) from public.notifications),
      'requests', (select count(*) from public.material_requests), 'incidents', (select count(*) from public.incidents), 'tickets', (select count(*) from public.maintenance_tickets),
      'ratings', (select count(*) from public.customer_feedback), 'cycles', (select count(*) from public.evaluation_cycles), 'messages', (select count(*) from public.admin_messages),
      'users', (select count(*) from public.users u where u.username in (select jsonb_array_elements_text(s.value) from public.settings s where s.key = 'demo_usernames')));
  end if;
  select count(*) into v_n from public._cleanup_ids(p_cat, p_before, p_project, p_cycle, p_hidden);
  if p_cat = 'evaluations' then
    v_extra := jsonb_build_object('evaluations', (select count(*) from public.evaluations e where e.cycle_id in (select x.id from public._cleanup_ids(p_cat, p_before, p_project, p_cycle, p_hidden) x)));
  end if;
  return jsonb_build_object('count', v_n) || v_extra;
end $$;

-- the rows themselves, for the Excel backup made BEFORE deleting (at most 5000)
create or replace function public.cleanup_rows(p_cat text, p_before timestamptz, p_project uuid default null, p_cycle uuid default null, p_hidden boolean default false)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_table text; v jsonb;
begin
  if not public.is_admin() then raise exception 'FORBIDDEN'; end if;
  v_table := case p_cat when 'notifications' then 'notifications' when 'audit' then 'audit_log' when 'shortages' then 'incidents' when 'evaluations' then 'evaluation_cycles'
                        when 'ratings' then 'customer_feedback' when 'maintenance' then 'maintenance_tickets' else null end;
  if v_table is null then raise exception 'BAD_CATEGORY'; end if;
  execute format('select coalesce(jsonb_agg(to_jsonb(t)), ''[]''::jsonb) from (select * from public.%I where id in (select x.id from public._cleanup_ids($1, $2, $3, $4, $5) x) limit 5000) t', v_table)
    into v using p_cat, p_before, p_project, p_cycle, p_hidden;
  return v;
end $$;

-- archive / restore / delete one category. Returns what was really affected and what is left.
create or replace function public.cleanup_run(p_cat text, p_mode text, p_before timestamptz, p_project uuid default null, p_cycle uuid default null, p_hidden boolean default false)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_ids uuid[]; v_n int := 0; v_table text;
begin
  if not public.is_admin() then raise exception 'FORBIDDEN'; end if;
  if p_mode not in ('archive', 'restore', 'delete') then raise exception 'BAD_MODE'; end if;
  v_table := case p_cat when 'notifications' then 'notifications' when 'audit' then 'audit_log' when 'shortages' then 'incidents' when 'evaluations' then 'evaluation_cycles'
                        when 'ratings' then 'customer_feedback' when 'maintenance' then 'maintenance_tickets' else null end;
  if v_table is null then raise exception 'BAD_CATEGORY'; end if;
  if p_mode in ('archive', 'restore') and p_cat not in ('evaluations', 'ratings', 'maintenance') then raise exception 'BAD_MODE'; end if;
  -- archive acts on the visible rows, restore on the hidden ones
  select coalesce(array_agg(x.id), '{}') into v_ids from public._cleanup_ids(p_cat, p_before, p_project, p_cycle, case p_mode when 'archive' then false when 'restore' then true else p_hidden end) x;
  perform set_config('app.audit_reason', 'تنظيف البيانات: ' || p_cat || ' / ' || p_mode, true);
  if p_mode = 'archive' then
    execute format('update public.%I set hidden_at = now() where id = any($1)', v_table) using v_ids;
  elsif p_mode = 'restore' then
    execute format('update public.%I set hidden_at = null where id = any($1)', v_table) using v_ids;
  else
    execute format('delete from public.%I where id = any($1)', v_table) using v_ids;
  end if;
  get diagnostics v_n = row_count;
  insert into public.audit_log (actor_id, action, table_name, reason, after)
  values (auth.uid(), 'cleanup', v_table, 'تنظيف البيانات', jsonb_build_object('category', p_cat, 'mode', p_mode, 'before', p_before, 'project', p_project, 'cycle', p_cycle, 'affected', v_n));
  return jsonb_build_object('affected', v_n, 'left', (public.cleanup_preview(p_cat, p_before, p_project, p_cycle, p_hidden) ->> 'count')::bigint);
end $$;

-- «حذف بيانات التجربة» (before launch): every operation and the demo accounts; items, groups, projects, apartments, warehouses, units,
-- settings and real accounts stay. The audit log stays.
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
  delete from public.holders where kind <> 'warehouse';
  delete from public.user_projects where user_id = any(v_users);
  delete from public.users where id = any(v_users);
  delete from auth.users where id = any(v_users);
  insert into public.audit_log (actor_id, action, table_name, reason, after) values (auth.uid(), 'cleanup', 'demo', 'حذف بيانات التجربة', r);
  return r;
end $$;

-- database size and files size (bytes) for the storage indicator
create or replace function public.storage_usage() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'FORBIDDEN'; end if;
  return jsonb_build_object('db', pg_database_size(current_database()), 'files', coalesce((select sum((o.metadata ->> 'size')::bigint) from storage.objects o), 0));
end $$;

-- the daily retention job: read notifications and old activity logs older than the days set on the cleanup page
create or replace function public.retention_cleanup() returns void
language plpgsql security definer set search_path = public as $$
declare v jsonb := coalesce((select value from public.settings where key = 'retention'), '{}'::jsonb);
begin
  delete from public.notifications where read_at is not null and created_at < now() - make_interval(days => coalesce((v ->> 'notifications_days')::int, 90));
  delete from public.audit_log where created_at < now() - make_interval(days => coalesce((v ->> 'audit_days')::int, 365));
end $$;
revoke execute on function public.retention_cleanup() from public, anon, authenticated;

do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'retention-cleanup';
    perform cron.schedule('retention-cleanup', '30 3 * * *', 'select public.retention_cleanup()');
  end if;
end $$;

revoke execute on function public.cleanup_preview(text, timestamptz, uuid, uuid, boolean), public.cleanup_rows(text, timestamptz, uuid, uuid, boolean),
  public.cleanup_run(text, text, timestamptz, uuid, uuid, boolean), public.cleanup_demo(), public.storage_usage() from public, anon;
grant execute on function public.cleanup_preview(text, timestamptz, uuid, uuid, boolean), public.cleanup_rows(text, timestamptz, uuid, uuid, boolean),
  public.cleanup_run(text, text, timestamptz, uuid, uuid, boolean), public.cleanup_demo(), public.storage_usage() to authenticated, service_role;
