-- V3 Round 1 (R1-C): several warehouses (main + project warehouses), several keepers per warehouse,
-- one person responsible for several warehouses. Balances are already per warehouse (holders.warehouse_id).

alter table public.warehouses add column if not exists kind text not null default 'project' check (kind in ('main', 'project'));
alter table public.warehouses add column if not exists project_id uuid references public.projects(id) on delete set null;

create table public.warehouse_keepers (
  id            uuid primary key default gen_random_uuid(),
  warehouse_id  uuid not null references public.warehouses(id) on delete cascade,
  user_id       uuid not null references public.users(id) on delete cascade,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  created_by    uuid default auth.uid(),
  unique (warehouse_id, user_id)
);
create index warehouse_keepers_user_idx on public.warehouse_keepers (user_id);
alter table public.warehouse_keepers enable row level security;
create trigger warehouse_keepers_updated_at before update on public.warehouse_keepers for each row execute function public.set_updated_at();
create trigger warehouse_keepers_audit after insert or update or delete on public.warehouse_keepers for each row execute function public.audit_row();
create policy warehouse_keepers_read on public.warehouse_keepers for select to authenticated using (true);
create policy warehouse_keepers_write on public.warehouse_keepers for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
grant select, insert, update, delete on public.warehouse_keepers to authenticated;
grant all on public.warehouse_keepers to service_role;

-- Safe migration of the single existing warehouse: it becomes the main warehouse, and everyone who could act on it
-- before (its keeper + everyone whose role or override grants warehouse.edit) becomes one of its keepers.
update public.warehouses set kind = 'main'
 where id = (select id from public.warehouses order by created_at limit 1)
   and not exists (select 1 from public.warehouses where kind = 'main');

insert into public.warehouse_keepers (warehouse_id, user_id)
select w.id, u.id
  from public.warehouses w, public.users u
 where w.kind = 'main' and u.is_active and (
        u.id = w.keeper_id
     or coalesce((select o.granted from public.user_permission_overrides o where o.user_id = u.id and o.permission_key = 'warehouse.edit'),
                 exists (select 1 from public.role_permissions rp where rp.role_id = u.role_id and rp.permission_key = 'warehouse.edit')))
   and u.role_id not in (select id from public.roles where kind = 'admin')
on conflict do nothing;

-- Who may act on a warehouse: admin, one of its keepers, or the manager of a keeper (any depth).
create or replace function public.can_edit_wh(p_wh uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select p_wh is not null and (public.is_admin() or exists (
    select 1 from public.warehouse_keepers k
     where k.warehouse_id = p_wh and (k.user_id = auth.uid() or public.in_my_team(k.user_id))))
$$;

-- The person who confirms a delivery INTO a warehouse: its first keeper (legacy keeper_id wins when set).
create or replace function public.wh_confirmer(p_wh uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select coalesce(
    (select w.keeper_id from public.warehouses w where w.id = p_wh and w.keeper_id in (select user_id from public.warehouse_keepers where warehouse_id = p_wh)),
    (select k.user_id from public.warehouse_keepers k join public.users u on u.id = k.user_id
      where k.warehouse_id = p_wh and u.is_active order by k.created_at limit 1))
$$;

create or replace function public.can_edit_wh_holder(p_holder uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.can_edit_wh((select h.warehouse_id from public.holders h where h.id = p_holder and h.kind = 'warehouse'))
$$;

-- Warehouses I work on (for the switch at the top of every warehouse screen)
create or replace function public.my_warehouse_ids() returns setof uuid
language sql stable security definer set search_path = public as $$
  select w.id from public.warehouses w where w.active and (
    public.is_admin() or exists (select 1 from public.warehouse_keepers k
                                  where k.warehouse_id = w.id and (k.user_id = auth.uid() or public.in_my_team(k.user_id))))
$$;

-- Acting for a holder: a warehouse holder now means "I am responsible for THAT warehouse".
create or replace function public.can_act_for_holder(p_holder uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_admin() or exists (
    select 1 from public.holders h where h.id = p_holder and (
         h.user_id = auth.uid()
      or (h.kind in ('apartment', 'floor', 'party') and h.project_id in (select public.my_project_ids())
          and public.is_project_staff())
      or (h.kind = 'warehouse' and public.can_edit_wh(h.warehouse_id))))
$$;

create or replace function public.receive_goods(p_warehouse uuid, p_party uuid, p_lines jsonb, p_notes text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_to uuid; v_id uuid; v_doc text;
begin
  if not exists (select 1 from public.warehouses where id = p_warehouse) then raise exception 'NOT_FOUND'; end if;
  if not public.can_edit_wh(p_warehouse) then raise exception 'NOT_ALLOWED'; end if;
  v_to := public.holder_for('warehouse', p_warehouse, null);
  v_id := public._new_transfer('receive_in', null, v_to, auth.uid(), null, null, 'confirmed', p_notes, null, p_lines, p_party);
  select doc_no into v_doc from public.transfers where id = v_id;
  return jsonb_build_object('id', v_id, 'doc_no', v_doc);
end $$;

-- create_transfer: "issue" must come from a warehouse I am responsible for; a delivery into a warehouse is confirmed by its keeper.
do $$
declare d text; n text;
begin
  select pg_get_functiondef('public.create_transfer(text, uuid, text, uuid, uuid, uuid, uuid, jsonb, text, uuid)'::regprocedure) into d;
  n := replace(d, 'v_from.kind <> ''warehouse'' or not (public.is_admin() or public.has_perm(''warehouse.edit''))',
                  'v_from.kind <> ''warehouse'' or not public.can_edit_wh_holder(p_from)');
  if n = d then raise exception 'create_transfer: issue check not found'; end if;
  d := n;
  n := replace(d, '(select keeper_id from public.warehouses where id = p_to_ref)', 'public.wh_confirmer(p_to_ref)');
  if n = d then raise exception 'create_transfer: keeper lookup not found'; end if;
  execute n;
end $$;

-- Remember the last project / warehouse / person per user (R1-E.28)
alter table public.user_prefs add column if not exists last_choice jsonb not null default '{}'::jsonb;

revoke execute on function public.can_edit_wh(uuid), public.wh_confirmer(uuid), public.can_edit_wh_holder(uuid),
  public.my_warehouse_ids(), public.can_act_for_holder(uuid), public.receive_goods(uuid, uuid, jsonb, text) from public, anon;
grant execute on function public.can_edit_wh(uuid), public.wh_confirmer(uuid), public.can_edit_wh_holder(uuid),
  public.my_warehouse_ids(), public.can_act_for_holder(uuid), public.receive_goods(uuid, uuid, jsonb, text) to authenticated, service_role;
