-- A banned auth account answers "banned" before it checks the password, so the login page could not tell a right password
-- from a wrong one for a waiting registration (it would tell anyone who knows the username that a request exists).
-- The waiting person's password is therefore also kept as a salted scrypt hash in a table nobody can read except the
-- server (RLS on, no policy, no audit trigger). It is deleted when the request is approved.
create table public.registration_secrets (
  user_id  uuid primary key references public.users(id) on delete cascade,
  secret   text not null,
  created_at timestamptz not null default now()
);
alter table public.registration_secrets enable row level security;
revoke all on public.registration_secrets from anon, authenticated;
grant all on public.registration_secrets to service_role;

drop function public.create_registration(uuid, text, text, text, text);
create or replace function public.create_registration(p_id uuid, p_username text, p_full_name text, p_phone text, p_auth_email text, p_secret text)
returns void language plpgsql security definer set search_path = public as $$
begin
  insert into public.users (id, username, full_name, phone, role_id, is_active, status, auth_email)
  values (p_id, lower(btrim(p_username)), btrim(p_full_name), nullif(btrim(coalesce(p_phone, '')), ''), null, false, 'pending', p_auth_email);
  insert into public.registration_secrets (user_id, secret) values (p_id, p_secret);
  perform public._notify_admins('info', 'registration', 'طلب تسجيل جديد: ' || btrim(p_full_name), 'بانتظار موافقتك واختيار الدور', '/registrations');
end $$;
revoke execute on function public.create_registration(uuid, text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.create_registration(uuid, text, text, text, text, text) to service_role;

create or replace function public.approve_registration(
  p_user uuid, p_roles uuid[], p_managers uuid[], p_departments uuid[], p_projects uuid[], p_warehouses uuid[]
) returns void language plpgsql security definer set search_path = public as $$
declare x uuid;
begin
  if not public.is_admin() then raise exception 'FORBIDDEN'; end if;
  if not exists (select 1 from public.users where id = p_user and status in ('pending', 'rejected')) then raise exception 'NOT_PENDING'; end if;
  if coalesce(array_length(p_roles, 1), 0) = 0 then raise exception 'ROLE_REQUIRED'; end if;
  update public.users set role_id = p_roles[1], status = 'active', is_active = true, reject_reason = null where id = p_user;
  delete from public.registration_secrets where user_id = p_user;
  foreach x in array p_roles loop insert into public.user_roles (user_id, role_id) values (p_user, x) on conflict do nothing; end loop;
  foreach x in array coalesce(p_managers, '{}') loop
    if x <> p_user then insert into public.reporting_lines (user_id, manager_id) values (p_user, x) on conflict do nothing; end if;
  end loop;
  foreach x in array coalesce(p_departments, '{}') loop insert into public.user_departments (user_id, department_id) values (p_user, x) on conflict do nothing; end loop;
  foreach x in array coalesce(p_projects, '{}') loop insert into public.user_projects (user_id, project_id) values (p_user, x) on conflict do nothing; end loop;
  foreach x in array coalesce(p_warehouses, '{}') loop insert into public.warehouse_keepers (user_id, warehouse_id) values (p_user, x) on conflict do nothing; end loop;
end $$;

-- the login reads the verifier together with the precheck (service role only)
create or replace function public.registration_secret(p_user uuid) returns text
language sql stable security definer set search_path = public as $$
  select secret from public.registration_secrets where user_id = p_user
$$;
revoke execute on function public.registration_secret(uuid) from public, anon, authenticated;
grant execute on function public.registration_secret(uuid) to service_role;
