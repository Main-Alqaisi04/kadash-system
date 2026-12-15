-- V3 R1-E / R1-I: ready kits (قوائم جاهزة), recent items, "repeat the last operation", font size preference.

alter table public.user_prefs add column if not exists font_size text not null default 'normal' check (font_size in ('normal', 'large', 'xlarge'));

create table public.item_kits (
  id          uuid primary key default gen_random_uuid(),
  name        text not null unique check (length(btrim(name)) > 0),
  active      boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  created_by  uuid default auth.uid()
);
create table public.item_kit_lines (
  id          uuid primary key default gen_random_uuid(),
  kit_id      uuid not null references public.item_kits(id) on delete cascade,
  item_id     uuid not null references public.items(id) on delete cascade,
  qty         numeric(14,3) not null check (qty > 0),
  condition   text not null default 'new' check (condition in ('new', 'used', 'damaged')),
  sort_order  int not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  created_by  uuid default auth.uid(),
  unique (kit_id, item_id, condition)
);
create index item_kit_lines_kit_idx on public.item_kit_lines (kit_id);

do $$
declare t text;
begin
  foreach t in array array['item_kits', 'item_kit_lines'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create trigger %I before update on public.%I for each row execute function public.set_updated_at()', t || '_updated_at', t);
    execute format('create trigger %I after insert or update or delete on public.%I for each row execute function public.audit_row()', t || '_audit', t);
    -- everyone picks from kits; only the admin creates them
    execute format('create policy %I on public.%I for select to authenticated using (true)', t || '_read', t);
    execute format('create policy %I on public.%I for all to authenticated using (public.is_admin()) with check (public.is_admin())', t || '_write', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end $$;

-- The items I touched most recently (sent, received or returned), newest first. Only transfers I can see (RLS).
create or replace function public.recent_items(p_limit int default 12) returns setof uuid
language sql stable security invoker set search_path = public as $$
  select x.item_id from (
    select l.item_id, max(t.created_at) as at
      from public.transfer_lines l join public.transfers t on t.id = l.transfer_id
     where (t.created_by = auth.uid() or t.receiver_user_id = auth.uid())
       and t.type in ('issue', 'handover', 'return', 'receive_in', 'consume')
     group by l.item_id) x
   order by x.at desc limit least(greatest(coalesce(p_limit, 12), 1), 50)
$$;

-- "كرّر آخر عملية": the last delivery I made (same items to the same person).
create or replace function public.last_operation() returns jsonb
language sql stable security invoker set search_path = public as $$
  select jsonb_build_object(
    'id', t.id, 'doc_no', t.doc_no, 'type', t.type, 'to_holder', t.to_holder,
    'to_kind', h.kind, 'to_ref', coalesce(h.user_id, h.party_id, h.warehouse_id, h.apartment_id, h.floor_id), 'to_project', h.project_id,
    'lines', (select coalesce(jsonb_agg(jsonb_build_object('item_id', l.item_id, 'qty', l.qty, 'condition', l.condition) order by l.created_at), '[]')
                from public.transfer_lines l where l.transfer_id = t.id))
    from public.transfers t join public.holders h on h.id = t.to_holder
   where t.created_by = auth.uid() and t.type in ('issue', 'handover') and t.status in ('pending', 'confirmed', 'partial')
   order by t.created_at desc limit 1
$$;

revoke execute on function public.recent_items(int), public.last_operation() from public, anon;
grant execute on function public.recent_items(int), public.last_operation() to authenticated, service_role;
