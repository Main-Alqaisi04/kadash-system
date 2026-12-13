-- Phase 2: project roles, structure (projects → buildings → floors → apartments), warehouses, vehicles,
-- external parties, units, items. Every table: RLS + updated_at + audit trigger.

-- ---------------------------------------------------------------------------
-- New roles (decision 56)
-- ---------------------------------------------------------------------------
insert into public.roles (key, name_ar, kind, is_system, sort) values
  ('project_manager', 'مدير مشروع',  'manager',  true, 24),
  ('site_supervisor', 'مراقب مشروع', 'employee', true, 37),
  ('guard',           'حارس',        'employee', true, 38)
on conflict (key) do nothing;

with defaults(role_key, main, more) as (values
  ('project_manager',
    array['admin.dashboard','tasks.mine','custody.mine','custody.apartments','projects.list','projects.apartments',
          'projects.requests','reports.list'],
    array['tasks.notifications','tasks.team','custody.move','reports.new','projects.items','projects.tools',
          'evaluations.mine','evaluations.team']),
  ('site_supervisor',
    array['tasks.mine','tasks.notifications','custody.mine','custody.apartments','reports.new','projects.apartments',
          'projects.requests','evaluations.mine'],
    array[]::text[]),
  ('guard',
    array['tasks.mine','tasks.notifications','custody.mine','reports.new','evaluations.mine'],
    array[]::text[])
)
insert into public.role_screens (role_id, screen_key, visible, placement)
select r.id, s.key, true, s.placement
  from defaults d
  join public.roles r on r.key = d.role_key
  cross join lateral (
    select unnest(d.main) as key, 'main' as placement
    union all
    select unnest(d.more), 'more'
  ) s
on conflict (role_id, screen_key) do nothing;

insert into public.role_permissions (role_id, permission_key)
select r.id, unnest(array[
  'projects.view','projects.export','custody.view','custody.edit','custody.export','reports.view','reports.approve',
  'evaluations.view','evaluations.edit','evaluations.approve','tasks.view','tasks.edit'])
  from public.roles r where r.key = 'project_manager'
on conflict (role_id, permission_key) do nothing;

-- New admin screen: الرصيد الافتتاحي (main menu for the admin role)
insert into public.role_screens (role_id, screen_key, visible, placement)
select r.id, 'admin.opening', true, 'main' from public.roles r where r.key = 'admin'
on conflict (role_id, screen_key) do nothing;

-- ---------------------------------------------------------------------------
-- Structure
-- ---------------------------------------------------------------------------
create table public.projects (
  id          uuid primary key default gen_random_uuid(),
  code        text unique,
  name        text not null unique check (length(trim(name)) > 0),
  location    text,
  status      text not null default 'active' check (status in ('active', 'paused', 'done')),
  manager_id  uuid references public.users(id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  created_by  uuid default auth.uid()
);

create table public.user_projects (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.users(id) on delete cascade,
  project_id  uuid not null references public.projects(id) on delete cascade,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  created_by  uuid default auth.uid(),
  unique (user_id, project_id)
);

create table public.buildings (
  id          uuid primary key default gen_random_uuid(),
  project_id  uuid not null references public.projects(id) on delete restrict,
  name        text not null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  created_by  uuid default auth.uid(),
  unique (project_id, name)
);

create table public.floors (
  id           uuid primary key default gen_random_uuid(),
  building_id  uuid not null references public.buildings(id) on delete restrict,
  number       int not null,
  name         text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  created_by   uuid default auth.uid(),
  unique (building_id, number)
);

create table public.apartment_types (
  id          uuid primary key default gen_random_uuid(),
  name        text not null unique,
  area        numeric(8,2),
  rooms       int,
  notes       text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  created_by  uuid default auth.uid()
);

create table public.apartments (
  id                 uuid primary key default gen_random_uuid(),
  floor_id           uuid not null references public.floors(id) on delete restrict,
  number             text not null,
  apartment_type_id  uuid references public.apartment_types(id) on delete set null,
  status             text not null default 'under_construction'
                     check (status in ('under_construction', 'ready', 'handed_over')),
  handed_over_at     timestamptz,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  created_by         uuid default auth.uid(),
  unique (floor_id, number)
);

create table public.warehouses (
  id          uuid primary key default gen_random_uuid(),
  name        text not null unique,
  location    text,
  keeper_id   uuid references public.users(id) on delete set null,
  active      boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  created_by  uuid default auth.uid()
);

create table public.vehicles (
  id          uuid primary key default gen_random_uuid(),
  plate       text not null unique,
  name        text,
  driver_id   uuid references public.users(id) on delete set null,
  active      boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  created_by  uuid default auth.uid()
);

-- Suppliers and contractors. A contractor can hold custody in a project (decision 56); they never log in.
create table public.external_parties (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  kind        text not null check (kind in ('supplier', 'contractor')),
  phone       text,
  project_id  uuid references public.projects(id) on delete set null,
  notes       text,
  active      boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  created_by  uuid default auth.uid(),
  unique (kind, name)
);

-- ---------------------------------------------------------------------------
-- Units and items
-- ---------------------------------------------------------------------------
-- Text key used to match names from files: trimmed, single spaces, no tatweel, Western digits, lower case.
create or replace function public.normalize_name(p text) returns text
language sql immutable as $$
  select lower(regexp_replace(trim(translate(coalesce(p, ''), 'ـ٠١٢٣٤٥٦٧٨٩', '0123456789')), '\s+', ' ', 'g'))
$$;

create table public.units (
  id             uuid primary key default gen_random_uuid(),
  name           text not null unique check (length(trim(name)) > 0),
  aliases        text[] not null default '{}',
  allow_decimal  boolean not null default false,
  active         boolean not null default true,
  sort           int not null default 100,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  created_by     uuid default auth.uid()
);

insert into public.units (name, aliases, allow_decimal, sort) values
  ('حبة', array['بالحبة', 'حبه', 'بالحبه'], false, 10),
  ('زوج', array['بالزوج'],                    false, 20),
  ('متر', array['بالمتر', 'م'],               true,  30),
  ('لوح', array['ألواح', 'الواح'],            false, 40)
on conflict (name) do nothing;

create sequence public.items_code_seq;

create table public.items (
  id               uuid primary key default gen_random_uuid(),
  code             text not null unique default ('ITM-' || lpad(nextval('public.items_code_seq')::text, 5, '0')),
  name             text not null check (length(trim(name)) > 0),
  normalized_name  text not null unique,
  -- consumables are consumed (waste controls, Phase 5); assets and tools are handed over and returned (decision 62)
  item_class       text not null default 'asset' check (item_class in ('consumable', 'asset', 'tool')),
  category         text,
  shape            text,
  size             text,
  unit_id          uuid not null references public.units(id) on delete restrict,
  est_price        numeric(12,2),
  source           text not null default 'manual' check (source in ('manual', 'import', 'opening')),
  active           boolean not null default true,
  notes            text,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  created_by       uuid default auth.uid()
);

create or replace function public.items_normalize() returns trigger
language plpgsql as $$
begin
  new.name := regexp_replace(trim(new.name), '\s+', ' ', 'g');
  new.normalized_name := public.normalize_name(new.name);
  return new;
end $$;
create trigger items_normalize before insert or update of name on public.items
  for each row execute function public.items_normalize();

create table public.unit_conversions (
  id          uuid primary key default gen_random_uuid(),
  item_id     uuid not null references public.items(id) on delete cascade,
  unit_id     uuid not null references public.units(id) on delete restrict,
  factor      numeric(12,3) not null check (factor > 0),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  created_by  uuid default auth.uid(),
  unique (item_id, unit_id)
);

-- Only tools with a serial number. Most tools are counted by quantity (the custody file has no serials).
create table public.tools (
  id          uuid primary key default gen_random_uuid(),
  item_id     uuid not null references public.items(id) on delete restrict,
  serial_no   text not null unique,
  condition   text not null default 'new' check (condition in ('new', 'used', 'damaged', 'lost')),
  notes       text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  created_by  uuid default auth.uid()
);

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------
-- Projects I work on: member, project manager, or (for managers) a project managed by someone in my team.
create or replace function public.my_project_ids() returns setof uuid
language sql stable security definer set search_path = public as $$
  select up.project_id from public.user_projects up where up.user_id = auth.uid()
  union
  select p.id from public.projects p
   where p.manager_id = auth.uid() or (p.manager_id is not null and public.in_my_team(p.manager_id))
$$;

create or replace function public.can_edit_catalog() returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_admin() or public.has_perm('warehouse.edit') or public.has_perm('projects.edit')
$$;

-- ---------------------------------------------------------------------------
-- Triggers + RLS
-- ---------------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['projects','user_projects','buildings','floors','apartment_types','apartments','warehouses',
                           'vehicles','external_parties','units','items','unit_conversions','tools'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create trigger %I before update on public.%I for each row execute function public.set_updated_at()',
                   t || '_updated_at', t);
    execute format('create trigger %I after insert or update or delete on public.%I for each row execute function public.audit_row()',
                   t || '_audit', t);
    -- Structure and catalog are reference data: every signed-in user may read them.
    execute format('create policy %I on public.%I for select to authenticated using (true)', t || '_read', t);
  end loop;

  -- Structure: admin or projects.edit
  foreach t in array array['projects','buildings','floors','apartment_types','apartments'] loop
    execute format('create policy %I on public.%I for all to authenticated
                      using (public.is_admin() or public.has_perm(''projects.edit''))
                      with check (public.is_admin() or public.has_perm(''projects.edit''))', t || '_write', t);
  end loop;

  -- Admin only
  foreach t in array array['user_projects','warehouses','vehicles'] loop
    execute format('create policy %I on public.%I for all to authenticated
                      using (public.is_admin()) with check (public.is_admin())', t || '_write', t);
  end loop;

  -- Catalog: admin, warehouse.edit or projects.edit
  foreach t in array array['external_parties','units','items','unit_conversions','tools'] loop
    execute format('create policy %I on public.%I for all to authenticated
                      using (public.can_edit_catalog()) with check (public.can_edit_catalog())', t || '_write', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- Settings: company name for printed documents (decision 64). The real name is typed in the UI.
-- ---------------------------------------------------------------------------
insert into public.settings (key, value) values
  ('company', '{"name_ar": "", "name_en": ""}'::jsonb)
on conflict (key) do nothing;

-- ---------------------------------------------------------------------------
-- Undo from the audit log also covers structure and catalog tables
-- ---------------------------------------------------------------------------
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
                          'role_permissions','user_permission_overrides','allowed_recipients','settings',
                          'projects','user_projects','buildings','floors','apartment_types','apartments',
                          'warehouses','vehicles','external_parties','units','items','unit_conversions','tools') then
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
     where k not in ('id', 'created_at', 'updated_at', 'created_by', 'seq', 'normalized_name', 'code');
    execute format('update public.%I set (%s) = (select %s from jsonb_populate_record(null::public.%I, $1)) where id = $2',
                   a.table_name, v_cols, v_cols, a.table_name) using a.before, a.record_id;
  end if;

  update public.audit_log set reverted_at = now(), reverted_by = auth.uid() where id = a.id;
  update public.audit_log set revert_of = a.id
   where id = (select id from public.audit_log where action = 'revert' and table_name = a.table_name
                 and record_id = a.record_id order by seq desc limit 1);
end $$;

-- ---------------------------------------------------------------------------
-- Grants + Realtime
-- ---------------------------------------------------------------------------
grant select, insert, update, delete on
  public.projects, public.user_projects, public.buildings, public.floors, public.apartment_types, public.apartments,
  public.warehouses, public.vehicles, public.external_parties, public.units, public.items, public.unit_conversions,
  public.tools
  to authenticated;
grant usage on sequence public.items_code_seq to authenticated;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
revoke execute on all functions in schema public from public, anon;
grant execute on function public.normalize_name(text), public.my_project_ids(), public.can_edit_catalog(),
  public.revert_audit(uuid, text) to authenticated;
grant execute on all functions in schema public to service_role;

do $$
declare t text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach t in array array['projects', 'apartments', 'items'] loop
      if not exists (select 1 from pg_publication_tables
                      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
        execute format('alter publication supabase_realtime add table public.%I', t);
      end if;
    end loop;
  end if;
end $$;

update public.app_meta set value = '2', updated_at = now() where key = 'schema_phase';
