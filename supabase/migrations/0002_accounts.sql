-- 0002_accounts: users, roles, screen + permission groups, reporting lines, settings, audit log.
-- Every table: uuid id, created_at, updated_at, created_by; RLS on; audited by audit_row().

-- ---------------------------------------------------------------------------
-- Generic helpers
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------
create table public.roles (
  id          uuid primary key default gen_random_uuid(),
  key         text not null unique check (key ~ '^[a-z0-9_]{2,40}$'),
  name_ar     text not null check (length(trim(name_ar)) between 2 and 60),
  kind        text not null check (kind in ('admin','manager','employee')),
  is_system   boolean not null default false,
  sort        int not null default 100,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  created_by  uuid default auth.uid()
);

create table public.departments (
  id          uuid primary key default gen_random_uuid(),
  name        text not null unique check (length(trim(name)) between 2 and 60),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  created_by  uuid default auth.uid()
);

create table public.users (
  id                 uuid primary key references auth.users(id) on delete cascade,
  username           text not null unique check (username ~ '^[a-z0-9._-]{3,30}$'),
  full_name          text not null check (length(trim(full_name)) between 2 and 80),
  phone              text,
  role_id            uuid not null references public.roles(id),
  department_id      uuid references public.departments(id) on delete set null,
  is_active          boolean not null default true,
  failed_login_count int not null default 0,
  locked_until       timestamptz,
  last_login_at      timestamptz,
  prefs              jsonb not null default '{}'::jsonb,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  created_by         uuid default auth.uid()
);
create index users_role_idx on public.users(role_id);

create table public.reporting_lines (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null unique references public.users(id) on delete cascade,
  manager_id  uuid not null references public.users(id) on delete cascade,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  created_by  uuid default auth.uid(),
  check (user_id <> manager_id)
);
create index reporting_lines_manager_idx on public.reporting_lines(manager_id);

create table public.role_screens (
  id          uuid primary key default gen_random_uuid(),
  role_id     uuid not null references public.roles(id) on delete cascade,
  screen_key  text not null,
  visible     boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  created_by  uuid default auth.uid(),
  unique (role_id, screen_key)
);

-- Per-user override on top of role_screens. visible null = follow the role; sort_order = menu order.
create table public.user_screens (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.users(id) on delete cascade,
  screen_key  text not null,
  visible     boolean,
  sort_order  int,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  created_by  uuid default auth.uid(),
  unique (user_id, screen_key)
);

create table public.permissions (
  id          uuid primary key default gen_random_uuid(),
  key         text not null unique,
  section     text not null,
  action      text not null check (action in ('view','edit','approve','export','delete')),
  label_ar    text not null,
  sort        int not null default 100,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  created_by  uuid default auth.uid(),
  unique (section, action)
);

create table public.role_permissions (
  id              uuid primary key default gen_random_uuid(),
  role_id         uuid not null references public.roles(id) on delete cascade,
  permission_key  text not null references public.permissions(key) on update cascade on delete cascade,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  created_by      uuid default auth.uid(),
  unique (role_id, permission_key)
);

create table public.user_permission_overrides (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references public.users(id) on delete cascade,
  permission_key  text not null references public.permissions(key) on update cascade on delete cascade,
  granted         boolean not null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  created_by      uuid default auth.uid(),
  unique (user_id, permission_key)
);

create table public.allowed_recipients (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references public.users(id) on delete cascade,
  recipient_id  uuid not null references public.users(id) on delete cascade,
  context       text not null check (context in ('deliver','assign')),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  created_by    uuid default auth.uid(),
  unique (user_id, recipient_id, context),
  check (user_id <> recipient_id)
);

create table public.settings (
  id          uuid primary key default gen_random_uuid(),
  key         text not null unique,
  value       jsonb not null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  created_by  uuid default auth.uid(),
  updated_by  uuid default auth.uid()
);

create table public.audit_log (
  id               uuid primary key default gen_random_uuid(),
  seq              bigint generated always as identity unique,
  created_at       timestamptz not null default now(),
  actor_id         uuid,
  impersonator_id  uuid,
  action           text not null,
  table_name       text not null,
  record_id        uuid,
  target_user_id   uuid,
  before           jsonb,
  after            jsonb,
  reason           text,
  reverted_at      timestamptz,
  reverted_by      uuid,
  revert_of        uuid references public.audit_log(id) on delete set null
);
create index audit_log_record_idx on public.audit_log(table_name, record_id, seq desc);
create index audit_log_actor_idx  on public.audit_log(actor_id, seq desc);
create index audit_log_target_idx on public.audit_log(target_user_id, seq desc);
create index audit_log_created_idx on public.audit_log(created_at desc);

create table public.doc_counters (
  id          uuid primary key default gen_random_uuid(),
  prefix      text not null,
  year        int not null,
  last_no     int not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  created_by  uuid default auth.uid(),
  unique (prefix, year)
);

-- ---------------------------------------------------------------------------
-- Identity helpers (security definer: they read users/roles without RLS recursion)
-- ---------------------------------------------------------------------------
create or replace function public.my_kind() returns text
language sql stable security definer set search_path = public as $$
  select r.kind from public.users u join public.roles r on r.id = u.role_id
  where u.id = auth.uid() and u.is_active
$$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.my_kind() = 'admin', false)
$$;

-- Everyone under p_manager, at any depth. UNION (not UNION ALL) stops on cycles.
create or replace function public.team_of(p_manager uuid) returns setof uuid
language sql stable security definer set search_path = public as $$
  with recursive t(id) as (
    select user_id from public.reporting_lines where manager_id = p_manager
    union
    select rl.user_id from public.reporting_lines rl join t on rl.manager_id = t.id
  )
  select id from t
$$;

create or replace function public.in_my_team(p_user uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.team_of(auth.uid()) x where x = p_user)
$$;

-- Effective permission: admin → always; otherwise user override, else role default.
create or replace function public.has_perm(p_key text) returns boolean
language sql stable security definer set search_path = public as $$
  select case
    when public.is_admin() then true
    else coalesce(
      (select o.granted from public.user_permission_overrides o
        where o.user_id = auth.uid() and o.permission_key = p_key),
      exists (select 1 from public.role_permissions rp join public.users u on u.role_id = rp.role_id
               where u.id = auth.uid() and u.is_active and rp.permission_key = p_key)
    )
  end
$$;

-- next_doc_no('TR') → 'TR-2027-00042'
create or replace function public.next_doc_no(p_prefix text) returns text
language plpgsql security definer set search_path = public as $$
declare
  v_year int := extract(year from now())::int;
  v_no   int;
begin
  insert into public.doc_counters (prefix, year, last_no) values (p_prefix, v_year, 1)
  on conflict (prefix, year) do update set last_no = public.doc_counters.last_no + 1, updated_at = now()
  returning last_no into v_no;
  return format('%s-%s-%s', p_prefix, v_year, lpad(v_no::text, 5, '0'));
end $$;

-- ---------------------------------------------------------------------------
-- Audit trigger
-- ---------------------------------------------------------------------------
-- Fields that change on every login and would only add noise to the audit log.
create or replace function public.audit_row() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_before jsonb;
  v_after  jsonb;
  v_id     uuid;
  v_target uuid;
  v_action text;
  v_changed int;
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

  insert into public.audit_log (actor_id, action, table_name, record_id, target_user_id, before, after, reason)
  values (auth.uid(), v_action, tg_table_name, v_id, v_target, v_before, v_after,
          nullif(current_setting('app.audit_reason', true), ''));
  return null;
end $$;

-- Explicit audit event for things that are not a row change (password reset, sign-out, login lock).
create or replace function public.audit_event(
  p_action text, p_table text, p_record uuid, p_target uuid, p_after jsonb default null
) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'NOT_SIGNED_IN'; end if;
  if p_action not in ('password_change','password_reset','signout','username_change','activate','deactivate') then
    raise exception 'BAD_ACTION';
  end if;
  if p_target <> auth.uid() and not public.is_admin() then raise exception 'FORBIDDEN'; end if;
  insert into public.audit_log (actor_id, action, table_name, record_id, target_user_id, after)
  values (auth.uid(), p_action, p_table, p_record, p_target, p_after);
end $$;

-- ---------------------------------------------------------------------------
-- Guards
-- ---------------------------------------------------------------------------
create or replace function public.guard_last_admin() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_was_admin boolean;
  v_still_admin boolean;
  v_others int;
begin
  select (r.kind = 'admin') into v_was_admin from public.roles r where r.id = old.role_id;
  if not (v_was_admin and old.is_active) then
    return coalesce(new, old);
  end if;
  if tg_op = 'UPDATE' then
    select (r.kind = 'admin') into v_still_admin from public.roles r where r.id = new.role_id;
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

create or replace function public.guard_reporting_cycle() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.manager_id = new.user_id
     or exists (select 1 from public.team_of(new.user_id) x where x = new.manager_id) then
    raise exception 'REPORTING_CYCLE' using hint = 'لا يمكن أن يكون الموظف مديراً لمديره';
  end if;
  return new;
end $$;

create or replace function public.guard_role_kind() returns trigger
language plpgsql as $$
begin
  if old.is_system and new.kind <> old.kind then
    raise exception 'SYSTEM_ROLE_KIND';
  end if;
  return new;
end $$;

-- ---------------------------------------------------------------------------
-- Triggers
-- ---------------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['roles','departments','users','reporting_lines','role_screens','user_screens',
                           'permissions','role_permissions','user_permission_overrides','allowed_recipients',
                           'settings','doc_counters']
  loop
    execute format('create trigger %I before update on public.%I for each row execute function public.set_updated_at()',
                   t || '_updated_at', t);
  end loop;
  foreach t in array array['roles','departments','users','reporting_lines','role_screens','user_screens',
                           'permissions','role_permissions','user_permission_overrides','allowed_recipients',
                           'settings']
  loop
    execute format('create trigger %I after insert or update or delete on public.%I for each row execute function public.audit_row()',
                   t || '_audit', t);
  end loop;
end $$;

create trigger users_last_admin before update or delete on public.users
  for each row execute function public.guard_last_admin();
create trigger reporting_lines_cycle before insert or update on public.reporting_lines
  for each row execute function public.guard_reporting_cycle();
create trigger roles_kind_guard before update on public.roles
  for each row execute function public.guard_role_kind();

create or replace function public.settings_touch() returns trigger
language plpgsql as $$
begin
  new.updated_by := auth.uid();
  return new;
end $$;
create trigger settings_updated_by before update on public.settings
  for each row execute function public.settings_touch();

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
alter table public.roles                     enable row level security;
alter table public.departments               enable row level security;
alter table public.users                     enable row level security;
alter table public.reporting_lines           enable row level security;
alter table public.role_screens              enable row level security;
alter table public.user_screens              enable row level security;
alter table public.permissions               enable row level security;
alter table public.role_permissions          enable row level security;
alter table public.user_permission_overrides enable row level security;
alter table public.allowed_recipients        enable row level security;
alter table public.settings                  enable row level security;
alter table public.audit_log                 enable row level security;
alter table public.doc_counters              enable row level security;

-- Reference tables: every signed-in user reads; only admins write.
do $$
declare t text;
begin
  foreach t in array array['roles','departments','role_screens','permissions','role_permissions','settings']
  loop
    execute format('create policy %I on public.%I for select to authenticated using (true)', t || '_read', t);
    execute format('create policy %I on public.%I for all to authenticated using (public.is_admin()) with check (public.is_admin())',
                   t || '_admin_write', t);
  end loop;
end $$;

-- users: self, own team (managers, recursive), or admin.
create policy users_read on public.users for select to authenticated
  using (id = auth.uid() or public.is_admin() or public.in_my_team(id));
create policy users_admin_write on public.users for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- Per-user tables: the user, his managers up the chain, or admin read; only admins write.
do $$
declare t text;
begin
  foreach t in array array['reporting_lines','user_screens','user_permission_overrides','allowed_recipients']
  loop
    execute format('create policy %I on public.%I for select to authenticated using (user_id = auth.uid() or public.is_admin() or public.in_my_team(user_id))',
                   t || '_read', t);
    execute format('create policy %I on public.%I for all to authenticated using (public.is_admin()) with check (public.is_admin())',
                   t || '_admin_write', t);
  end loop;
end $$;

-- audit_log: admins read. Rows are written only by triggers / security definer functions.
create policy audit_log_admin_read on public.audit_log for select to authenticated using (public.is_admin());
-- doc_counters: no policies (only next_doc_no touches it).

-- ---------------------------------------------------------------------------
-- RPCs used by the app
-- ---------------------------------------------------------------------------

-- Selection lists: minimal public directory of active users (no phone, no flags).
create or replace function public.directory()
returns table (id uuid, full_name text, username text, role_key text, role_name text, role_kind text)
language sql stable security definer set search_path = public as $$
  select u.id, u.full_name, u.username, r.key, r.name_ar, r.kind
    from public.users u join public.roles r on r.id = u.role_id
   where u.is_active and auth.uid() is not null
   order by u.full_name
$$;

-- Everything the shell needs about the signed-in user, in one round trip.
create or replace function public.get_me() returns jsonb
language sql stable security definer set search_path = public, auth as $$
  select case when u.id is null then null else jsonb_build_object(
    'id', u.id,
    'username', u.username,
    'full_name', u.full_name,
    'phone', u.phone,
    'is_active', u.is_active,
    'role_id', r.id,
    'role_key', r.key,
    'role_name', r.name_ar,
    'kind', r.kind,
    'department', (select d.name from public.departments d where d.id = u.department_id),
    'manager_name', (select m.full_name from public.reporting_lines rl join public.users m on m.id = rl.manager_id
                      where rl.user_id = u.id),
    'session_ok', exists (select 1 from auth.sessions s
                           where s.id = nullif(auth.jwt() ->> 'session_id', '')::uuid and s.user_id = u.id),
    'role_screens', coalesce((select jsonb_object_agg(rs.screen_key, rs.visible) from public.role_screens rs
                               where rs.role_id = r.id), '{}'::jsonb),
    'user_screens', coalesce((select jsonb_agg(jsonb_build_object('key', us.screen_key, 'visible', us.visible,
                                                                  'sort', us.sort_order))
                                from public.user_screens us where us.user_id = u.id), '[]'::jsonb),
    'role_perms', coalesce((select jsonb_agg(rp.permission_key) from public.role_permissions rp
                             where rp.role_id = r.id), '[]'::jsonb),
    'user_perms', coalesce((select jsonb_object_agg(o.permission_key, o.granted)
                             from public.user_permission_overrides o where o.user_id = u.id), '{}'::jsonb)
  ) end
  from (select auth.uid() as uid) me
  left join public.users u on u.id = me.uid
  left join public.roles r on r.id = u.role_id
$$;

-- Login support (called by the server with the secret key only).
create or replace function public.login_precheck(p_username text)
returns table (user_id uuid, is_active boolean, locked_until timestamptz)
language sql stable security definer set search_path = public as $$
  select u.id, u.is_active, case when u.locked_until > now() then u.locked_until end
    from public.users u where u.username = lower(trim(p_username))
$$;

-- Counts a failed login. At 10 failures the account locks for 15 minutes. Returns the lock end, if locked now.
create or replace function public.register_failed_login(p_username text) returns timestamptz
language plpgsql security definer set search_path = public as $$
declare
  v_user public.users%rowtype;
begin
  select * into v_user from public.users where username = lower(trim(p_username)) for update;
  if not found then return null; end if;
  if v_user.failed_login_count + 1 >= 10 then
    perform set_config('app.audit_action', 'lock', true);
    perform set_config('app.audit_reason', '10 محاولات دخول خاطئة', true);
    update public.users set failed_login_count = 0, locked_until = now() + interval '15 minutes'
     where id = v_user.id;
    return now() + interval '15 minutes';
  end if;
  update public.users set failed_login_count = failed_login_count + 1 where id = v_user.id;
  return null;
end $$;

create or replace function public.register_login_success(p_user uuid) returns void
language sql security definer set search_path = public as $$
  update public.users set failed_login_count = 0, last_login_at = now() where id = p_user
$$;

-- Admin: unlock now.
create or replace function public.admin_unlock_user(p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'FORBIDDEN'; end if;
  perform set_config('app.audit_action', 'unlock', true);
  update public.users set locked_until = null, failed_login_count = 0 where id = p_user;
end $$;

-- Admin: end every session of a user (all devices). Their refresh tokens go with the sessions.
create or replace function public.admin_signout_user(p_user uuid) returns void
language plpgsql security definer set search_path = public, auth as $$
begin
  if not public.is_admin() then raise exception 'FORBIDDEN'; end if;
  delete from auth.sessions where user_id = p_user;
  insert into public.audit_log (actor_id, action, table_name, record_id, target_user_id)
  values (auth.uid(), 'signout', 'users', p_user, p_user);
end $$;

-- Admin: undo one audit entry. Only the latest change of a record can be undone.
create or replace function public.revert_audit(p_audit uuid, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
declare
  a public.audit_log%rowtype;
  v_cols text;
begin
  if not public.is_admin() then raise exception 'FORBIDDEN'; end if;
  if coalesce(trim(p_reason), '') = '' then raise exception 'REASON_REQUIRED'; end if;

  select * into a from public.audit_log where id = p_audit for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if a.reverted_at is not null then raise exception 'ALREADY_REVERTED'; end if;
  if a.action not in ('insert','update','delete','revert','unlock','lock') then raise exception 'NOT_REVERTIBLE'; end if;
  if a.table_name not in ('roles','departments','users','reporting_lines','role_screens','user_screens',
                          'role_permissions','user_permission_overrides','allowed_recipients','settings') then
    raise exception 'NOT_REVERTIBLE';
  end if;
  if a.table_name = 'users' and a.before is null then raise exception 'NOT_REVERTIBLE'; end if; -- account creation
  if a.table_name = 'users' and a.after is null then raise exception 'NOT_REVERTIBLE'; end if;  -- account deletion
  if exists (select 1 from public.audit_log l
              where l.table_name = a.table_name and l.record_id = a.record_id and l.seq > a.seq) then
    raise exception 'NOT_LATEST';
  end if;

  perform set_config('app.audit_action', 'revert', true);
  perform set_config('app.audit_reason', p_reason, true);

  if a.before is null then
    execute format('delete from public.%I where id = $1', a.table_name) using a.record_id;
  elsif a.after is null then
    execute format('insert into public.%I select * from jsonb_populate_record(null::public.%I, $1)',
                   a.table_name, a.table_name) using a.before;
  else
    select string_agg(format('%I', k), ', ') into v_cols
      from jsonb_object_keys(a.before) k
     where k not in ('id', 'created_at', 'updated_at', 'created_by', 'seq');
    execute format('update public.%I set (%s) = (select %s from jsonb_populate_record(null::public.%I, $1)) where id = $2',
                   a.table_name, v_cols, v_cols, a.table_name) using a.before, a.record_id;
  end if;

  update public.audit_log set reverted_at = now(), reverted_by = auth.uid() where id = a.id;
  update public.audit_log set revert_of = a.id
   where id = (select id from public.audit_log where action = 'revert' and table_name = a.table_name
                 and record_id = a.record_id order by seq desc limit 1);
end $$;

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------
revoke all on all tables in schema public from anon;
grant select, insert, update, delete on
  public.roles, public.departments, public.users, public.reporting_lines, public.role_screens,
  public.user_screens, public.permissions, public.role_permissions, public.user_permission_overrides,
  public.allowed_recipients, public.settings
  to authenticated;
grant select on public.audit_log to authenticated;
grant all on all tables in schema public to service_role;

revoke execute on all functions in schema public from public, anon;
grant execute on function
  public.my_kind(), public.is_admin(), public.team_of(uuid), public.in_my_team(uuid), public.has_perm(text),
  public.directory(), public.get_me(), public.audit_event(text, text, uuid, uuid, jsonb),
  public.admin_unlock_user(uuid), public.admin_signout_user(uuid), public.revert_audit(uuid, text),
  public.next_doc_no(text)
  to authenticated;
grant execute on function
  public.login_precheck(text), public.register_failed_login(text), public.register_login_success(uuid)
  to service_role;
grant execute on all functions in schema public to service_role;

update public.app_meta set value = '1', updated_at = now() where key = 'schema_phase';
