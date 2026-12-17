-- R1 fixes (items 69, 77-80): a minimum quantity per item, low-stock list, and ONE cheap call for every dashboard counter.
alter table public.items add column if not exists min_qty numeric(14,3) check (min_qty is null or min_qty >= 0);

-- items whose usable balance (new + used) in warehouses fell below the item's minimum
create or replace function public.low_stock() returns table (item_id uuid, item text, unit text, qty numeric, min_qty numeric)
language sql stable security invoker set search_path = public as $$
  select i.id, i.name::text, u.name::text, coalesce(b.q, 0), i.min_qty
    from public.items i
    join public.units u on u.id = i.unit_id
    left join lateral (select sum(s.qty) q from public.v_stock s join public.holders h on h.id = s.holder_id
                        where s.item_id = i.id and h.kind = 'warehouse' and s.condition in ('new', 'used')) b on true
   where i.active and i.min_qty is not null and coalesce(b.q, 0) < i.min_qty
   order by coalesce(b.q, 0) - i.min_qty
   limit 50
$$;

-- every counter of the admin dashboard in one round trip (RLS decides what the caller may count)
create or replace function public.dash_counts() returns jsonb
language sql stable security invoker set search_path = public as $$
  select jsonb_build_object(
    'shortages',       (select count(*) from public.incidents where kind = 'shortage' and status <> 'closed'),
    'transit',         (select count(*) from public.transfers where status = 'pending'),
    'urgent_maint',    (select count(*) from public.maintenance_tickets where priority = 'urgent' and status in ('new', 'assigned', 'in_progress')),
    'new_requests',    (select count(*) from public.material_requests where status = 'approved'),
    'awaiting',        (select count(*) from public.material_requests where status = 'pending_approval'),
    'close_approvals', (select count(*) from public.close_approvals where status = 'pending'),
    'new_ratings',     (select count(*) from public.customer_feedback where not is_read),
    'maint_requests',  (select count(*) from public.maintenance_tickets where source = 'portal' and status not in ('done', 'closed')),
    'late_maint',      (select count(*) from public.maintenance_tickets where due_at < now() and status in ('new', 'assigned', 'in_progress')),
    'new_items',       (select count(*) from public.items where review_status = 'pending'),
    'new_users',       (select count(*) from public.users where created_at > now() - interval '7 days' and is_active),
    'today_transfers', (select count(*) from public.transfers where type in ('issue', 'handover', 'return') and status <> 'cancelled' and created_at >= date_trunc('day', now() at time zone 'Asia/Amman') at time zone 'Asia/Amman'),
    'old_custody',     (select count(*) from public.tasks where type = 'return' and status = 'open' and created_at < now() - interval '14 days'),
    'low_stock',       (select count(*) from public.low_stock()),
    'open_reports',    (select count(*) from public.incidents where status <> 'closed')
  )
$$;
revoke execute on function public.low_stock(), public.dash_counts() from public, anon;
grant execute on function public.low_stock(), public.dash_counts() to authenticated, service_role;
