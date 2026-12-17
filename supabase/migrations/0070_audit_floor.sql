-- Security review of 0067: the audit log keeps at least 30 days, enforced in SQL (not only in the page).
create or replace function public._cleanup_ids(p_cat text, p_before timestamptz, p_project uuid, p_cycle uuid, p_hidden boolean)
returns table (id uuid) language plpgsql stable security definer set search_path = public as $$
begin
  if p_cat = 'notifications' then
    return query select n.id from public.notifications n where n.read_at is not null and n.created_at < p_before;
  elsif p_cat = 'audit' then
    -- security review: the audit log can never be wiped: a floor of 30 days is enforced here, whatever the caller asks
    return query select a.id from public.audit_log a where a.created_at < least(p_before, now() - interval '30 days');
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

create or replace function public.retention_cleanup() returns void
language plpgsql security definer set search_path = public as $$
declare v jsonb := coalesce((select value from public.settings where key = 'retention'), '{}'::jsonb);
begin
  delete from public.notifications where read_at is not null and created_at < now() - make_interval(days => coalesce((v ->> 'notifications_days')::int, 90));
  delete from public.audit_log where created_at < now() - make_interval(days => greatest(30, coalesce((v ->> 'audit_days')::int, 365)));
end $$;
