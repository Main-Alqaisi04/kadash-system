-- Round 2 (item 6): self-registration of new employees.
-- users.status: pending (waiting for the admin) / active / rejected. A pending account has no role and is also banned at
-- the auth service, so it cannot read anything. Usernames have no rules (Arabic, spaces ...): the auth identity is the
-- separate users.auth_email (legacy accounts keep username@ops.internal, auth_email empty).

alter table public.users drop constraint users_username_check;
alter table public.users add constraint users_username_check check (length(btrim(username)) between 1 and 60);
alter table public.users alter column role_id drop not null;
alter table public.users add column status text not null default 'active' check (status in ('pending', 'active', 'rejected'));
alter table public.users add column auth_email text unique;
alter table public.users add column reject_reason text;
alter table public.users add constraint users_role_when_active check (status <> 'active' or role_id is not null);

-- older code and triggers must cope with a person without a role
create or replace function public.sync_user_roles() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.role_id is null then return null; end if;
  if tg_op = 'INSERT' then
    insert into public.user_roles (user_id, role_id) values (new.id, new.role_id) on conflict do nothing;
  elsif not exists (select 1 from public.user_roles where user_id = new.id and role_id = new.role_id) then
    delete from public.user_roles where user_id = new.id;
    insert into public.user_roles (user_id, role_id) values (new.id, new.role_id);
  end if;
  return null;
end $$;

create or replace function public.guard_last_admin() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_was_admin boolean;
  v_still_admin boolean;
  v_others int;
begin
  select coalesce(r.kind = 'admin', false) into v_was_admin from public.roles r where r.id = old.role_id;
  if not (coalesce(v_was_admin, false) and old.is_active) then
    return coalesce(new, old);
  end if;
  if tg_op = 'UPDATE' then
    select coalesce(r.kind = 'admin', false) into v_still_admin from public.roles r where r.id = new.role_id;
    if v_still_admin and new.is_active then return new; end if;
  end if;
  select count(*) into v_others
    from public.users u join public.roles r on r.id = u.role_id
   where r.kind = 'admin' and u.is_active and u.id <> old.id;
  if v_others = 0 then
    raise exception 'LAST_ADMIN' using hint = 'لا يمكن إيقاف أو تغيير دور آخر أدمن نشط';
  end if;
  return coalesce(new, old);
end $$;

-- login: the precheck also returns the auth identity and the status
drop function public.login_precheck(text);
create or replace function public.login_precheck(p_username text)
returns table (user_id uuid, is_active boolean, locked_until timestamptz, auth_email text, status text)
language sql stable security definer set search_path = public as $$
  select u.id, u.is_active, case when u.locked_until > now() then u.locked_until end, u.auth_email, u.status
    from public.users u where u.username = lower(btrim(p_username))
$$;
revoke execute on function public.login_precheck(text) from public, anon, authenticated;
grant execute on function public.login_precheck(text) to service_role;

-- rate limit for the public registration form (key = hash of the caller's address)
create table public.signup_attempts (
  id          uuid primary key default gen_random_uuid(),
  key         text not null,
  created_at  timestamptz not null default now()
);
create index signup_attempts_key_idx on public.signup_attempts (key, created_at desc);
alter table public.signup_attempts enable row level security;   -- no policy: only the service role touches it

create or replace function public.signup_allowed(p_key text) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  delete from public.signup_attempts where created_at < now() - interval '2 days';
  if (select count(*) from public.signup_attempts where key = p_key and created_at > now() - interval '1 hour') >= 5 then return false; end if;
  if (select count(*) from public.signup_attempts where created_at > now() - interval '1 hour') >= 60 then return false; end if;
  insert into public.signup_attempts (key) values (p_key);
  return true;
end $$;

create or replace function public.create_registration(p_id uuid, p_username text, p_full_name text, p_phone text, p_auth_email text)
returns void language plpgsql security definer set search_path = public as $$
begin
  insert into public.users (id, username, full_name, phone, role_id, is_active, status, auth_email)
  values (p_id, lower(btrim(p_username)), btrim(p_full_name), nullif(btrim(coalesce(p_phone, '')), ''), null, false, 'pending', p_auth_email);
  perform public._notify_admins('info', 'registration', 'طلب تسجيل جديد: ' || btrim(p_full_name), 'بانتظار موافقتك واختيار الدور', '/registrations');
end $$;

-- the admin approves with everything chosen in one go (atomic, audited by the table triggers)
create or replace function public.approve_registration(
  p_user uuid, p_roles uuid[], p_managers uuid[], p_departments uuid[], p_projects uuid[], p_warehouses uuid[]
) returns void language plpgsql security definer set search_path = public as $$
declare x uuid;
begin
  if not public.is_admin() then raise exception 'FORBIDDEN'; end if;
  if not exists (select 1 from public.users where id = p_user and status in ('pending', 'rejected')) then raise exception 'NOT_PENDING'; end if;
  if coalesce(array_length(p_roles, 1), 0) = 0 then raise exception 'ROLE_REQUIRED'; end if;
  update public.users set role_id = p_roles[1], status = 'active', is_active = true, reject_reason = null where id = p_user;
  foreach x in array p_roles loop insert into public.user_roles (user_id, role_id) values (p_user, x) on conflict do nothing; end loop;
  foreach x in array coalesce(p_managers, '{}') loop
    if x <> p_user then insert into public.reporting_lines (user_id, manager_id) values (p_user, x) on conflict do nothing; end if;
  end loop;
  foreach x in array coalesce(p_departments, '{}') loop insert into public.user_departments (user_id, department_id) values (p_user, x) on conflict do nothing; end loop;
  foreach x in array coalesce(p_projects, '{}') loop insert into public.user_projects (user_id, project_id) values (p_user, x) on conflict do nothing; end loop;
  foreach x in array coalesce(p_warehouses, '{}') loop insert into public.warehouse_keepers (user_id, warehouse_id) values (p_user, x) on conflict do nothing; end loop;
end $$;

create or replace function public.reject_registration(p_user uuid, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'FORBIDDEN'; end if;
  update public.users set status = 'rejected', is_active = false, reject_reason = nullif(btrim(coalesce(p_reason, '')), '')
   where id = p_user and status = 'pending';
  if not found then raise exception 'NOT_PENDING'; end if;
end $$;

revoke execute on function public.signup_allowed(text), public.create_registration(uuid, text, text, text, text) from public, anon, authenticated;
grant execute on function public.signup_allowed(text), public.create_registration(uuid, text, text, text, text) to service_role;
revoke execute on function public.approve_registration(uuid, uuid[], uuid[], uuid[], uuid[], uuid[]), public.reject_registration(uuid, text) from public, anon;
grant execute on function public.approve_registration(uuid, uuid[], uuid[], uuid[], uuid[], uuid[]), public.reject_registration(uuid, text) to authenticated;

-- dashboard: the counters of Round 2 live in dash_counts_r2() so later steps only extend that one
create or replace function public.dash_counts_r2() returns jsonb
language sql stable security invoker set search_path = public as $$
  select jsonb_build_object(
    'pending_regs', (select count(*) from public.users where status = 'pending')
  )
$$;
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
    'new_users',       (select count(*) from public.users where status = 'active' and created_at > now() - interval '7 days'),
    'today_transfers', (select count(*) from public.transfers where type in ('issue', 'handover', 'return') and status <> 'cancelled' and created_at >= date_trunc('day', now() at time zone 'Asia/Amman') at time zone 'Asia/Amman'),
    'low_stock',       (select count(*) from public.low_stock()),
    'open_reports',    (select count(*) from public.incidents where status <> 'closed')
  ) || public.dash_counts_r2()
$$;
