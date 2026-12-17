-- R1B (6): the top numbers must equal the list they open.
-- transit: the /transfers list shows issue / handover / return in transit, so the number counts exactly those.
-- new: running_maint (assigned / in progress) and approvals (material requests + closings waiting) for the tile library.
create or replace function public.dash_counts() returns jsonb
language sql stable security invoker set search_path = public as $$
  select jsonb_build_object(
    'shortages',       (select count(*) from public.incidents where kind = 'shortage' and status <> 'closed'),
    'transit',         (select count(*) from public.transfers where status = 'pending' and type in ('issue', 'handover', 'return')),
    'urgent_maint',    (select count(*) from public.maintenance_tickets where hidden_at is null and priority = 'urgent' and status in ('new', 'assigned', 'in_progress')),
    'running_maint',   (select count(*) from public.maintenance_tickets where hidden_at is null and status = 'in_progress'),
    'new_requests',    (select count(*) from public.material_requests where status = 'approved'),
    'awaiting',        (select count(*) from public.material_requests where status = 'pending_approval'),
    'close_approvals', (select count(*) from public.close_approvals where status = 'pending'),
    'new_ratings',     (select count(*) from public.customer_feedback where not is_read and hidden_at is null),
    'maint_requests',  (select count(*) from public.maintenance_tickets where hidden_at is null and source = 'portal' and status not in ('done', 'closed')),
    'late_maint',      (select count(*) from public.maintenance_tickets where hidden_at is null and due_at < now() and status in ('new', 'assigned', 'in_progress')),
    'new_items',       (select count(*) from public.items where review_status = 'pending'),
    'new_users',       (select count(*) from public.users where created_at > now() - interval '7 days'),
    'today_transfers', (select count(*) from public.transfers where type in ('issue', 'handover', 'return') and status <> 'cancelled' and created_at >= date_trunc('day', now() at time zone 'Asia/Amman') at time zone 'Asia/Amman'),
    'low_stock',       (select count(*) from public.low_stock()),
    'open_reports',    (select count(*) from public.incidents where status <> 'closed')
  )
$$;
