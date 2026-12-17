-- Round 2 (items 8, 9): admin accounts lock after 5 wrong attempts (everybody else keeps 10); code by email when an
-- admin signs in from a new device (built SWITCHED OFF: settings.admin_security.email_code = false).

alter table public.users add column contact_email text check (contact_email is null or contact_email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$');

insert into public.settings (key, value) values ('admin_security', '{"email_code": false, "tested_at": null}'::jsonb)
  on conflict (key) do nothing;

-- ---- lock: 5 for admin accounts, 10 for the rest -----------------------------------------------------------------
create or replace function public.register_failed_login(p_username text) returns timestamptz
language plpgsql security definer set search_path = public as $$
declare
  v_user public.users%rowtype; v_limit int;
begin
  select * into v_user from public.users where username = lower(trim(p_username)) for update;
  if not found then return null; end if;
  v_limit := case when exists (select 1 from public.user_roles ur join public.roles r on r.id = ur.role_id
                                where ur.user_id = v_user.id and r.kind = 'admin') then 5 else 10 end;
  if v_user.failed_login_count + 1 >= v_limit then
    perform set_config('app.audit_action', 'lock', true);
    perform set_config('app.audit_reason', v_limit || ' محاولات دخول خاطئة', true);
    update public.users set failed_login_count = 0, locked_until = now() + interval '15 minutes' where id = v_user.id;
    return now() + interval '15 minutes';
  end if;
  update public.users set failed_login_count = failed_login_count + 1 where id = v_user.id;
  return null;
end $$;

-- ---- trusted devices + one-time codes (server only: RLS on, no policy) ---------------------------------------------
create table public.trusted_devices (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.users(id) on delete cascade,
  token_hash  text not null,
  label       text,
  created_at  timestamptz not null default now(),
  last_used_at timestamptz not null default now(),
  unique (user_id, token_hash)
);
create table public.login_codes (
  user_id    uuid primary key references public.users(id) on delete cascade,
  code_hash  text not null,
  expires_at timestamptz not null,
  attempts   int not null default 0,
  sent_at    timestamptz[] not null default '{}'
);
alter table public.trusted_devices enable row level security;
alter table public.login_codes enable row level security;
revoke all on public.trusted_devices, public.login_codes from anon, authenticated;

create or replace function public.device_trusted(p_user uuid, p_hash text) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  update public.trusted_devices set last_used_at = now() where user_id = p_user and token_hash = p_hash;
  return found;
end $$;

create or replace function public.device_trust(p_user uuid, p_hash text, p_label text) returns void
language sql security definer set search_path = public as $$
  insert into public.trusted_devices (user_id, token_hash, label) values (p_user, p_hash, left(p_label, 120))
  on conflict (user_id, token_hash) do update set last_used_at = now()
$$;

-- stores a new code: at most 5 codes per hour per person (so the mailbox cannot be flooded)
create or replace function public.login_code_store(p_user uuid, p_hash text) returns boolean
language plpgsql security definer set search_path = public as $$
declare v_sent timestamptz[];
begin
  select coalesce(array(select s from unnest(sent_at) s where s > now() - interval '1 hour'), '{}') into v_sent
    from public.login_codes where user_id = p_user;
  v_sent := coalesce(v_sent, '{}');
  if array_length(v_sent, 1) >= 5 then return false; end if;
  insert into public.login_codes (user_id, code_hash, expires_at, attempts, sent_at)
  values (p_user, p_hash, now() + interval '10 minutes', 0, v_sent || now())
  on conflict (user_id) do update set code_hash = excluded.code_hash, expires_at = excluded.expires_at, attempts = 0, sent_at = excluded.sent_at;
  return true;
end $$;

-- true once, if the code is right, not expired, and fewer than 5 wrong tries were made
create or replace function public.login_code_check(p_user uuid, p_hash text) returns boolean
language plpgsql security definer set search_path = public as $$
declare v public.login_codes%rowtype;
begin
  select * into v from public.login_codes where user_id = p_user for update;
  if not found or v.expires_at < now() or v.attempts >= 5 then return false; end if;
  if v.code_hash <> p_hash then
    update public.login_codes set attempts = attempts + 1 where user_id = p_user;
    return false;
  end if;
  update public.login_codes set expires_at = now() where user_id = p_user;  -- one use
  return true;
end $$;

-- the admin (or a manager of devices) can forget every trusted device of a person
create or replace function public.forget_devices(p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'FORBIDDEN'; end if;
  delete from public.trusted_devices where user_id = p_user;
end $$;

revoke execute on function public.device_trusted(uuid, text), public.device_trust(uuid, text, text),
  public.login_code_store(uuid, text), public.login_code_check(uuid, text) from public, anon, authenticated;
revoke execute on function public.forget_devices(uuid) from public, anon;
grant execute on function public.forget_devices(uuid) to authenticated;
grant execute on all functions in schema public to service_role;
