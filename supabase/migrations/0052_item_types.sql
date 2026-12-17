-- R1 fixes (items 14, 17): only two item types — عدة (tool) and مواد (consumable). Old "أصل" items become عدة.
update public.items set item_class = 'tool' where item_class = 'asset';
alter table public.items drop constraint if exists items_item_class_check;
alter table public.items add constraint items_item_class_check check (item_class in ('consumable', 'tool'));
alter table public.items alter column item_class set default 'tool';

create or replace function public.create_pending_item(p_name text, p_unit uuid, p_class text default 'consumable') returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_name text := regexp_replace(btrim(coalesce(p_name, '')), '\s+', ' ', 'g'); v_who text;
begin
  if auth.uid() is null then raise exception 'NOT_ALLOWED'; end if;
  if v_name = '' then raise exception 'NAME_REQUIRED'; end if;
  if p_class not in ('consumable', 'tool') then raise exception 'BAD_CLASS'; end if;
  select i.id into v_id from public.items i where i.normalized_name = public.normalize_name(v_name);
  if found then return v_id; end if;
  if not exists (select 1 from public.units where id = p_unit) then raise exception 'NOT_FOUND'; end if;
  insert into public.items (name, unit_id, item_class, source, review_status, proposed_by)
  values (v_name, p_unit, p_class, 'manual', 'pending', auth.uid()) returning id into v_id;
  select full_name into v_who from public.users where id = auth.uid();
  perform public._notify_admins('info', 'item_review', 'مادة جديدة بانتظار المراجعة', v_name || ' - أضافها ' || coalesce(v_who, ''), '/items?review=1');
  return v_id;
end $$;

-- After an opening import the admin chooses the type / group of the items that import created (they all start as عدة).
create or replace function public.set_import_class(p_import uuid, p_class text, p_group uuid) returns int
language plpgsql security definer set search_path = public as $$
declare v_n int; v_at timestamptz;
begin
  if not public.is_admin() then raise exception 'FORBIDDEN'; end if;
  if p_class is not null and p_class not in ('consumable', 'tool') then raise exception 'BAD_CLASS'; end if;
  select created_at into v_at from public.opening_imports where id = p_import;
  if v_at is null then raise exception 'NOT_FOUND'; end if;
  update public.items set item_class = coalesce(p_class, item_class), group_id = coalesce(p_group, group_id)
   where source = 'opening' and created_at = v_at;
  get diagnostics v_n = row_count;
  return v_n;
end $$;
revoke execute on function public.set_import_class(uuid, text, uuid) from public, anon;
grant execute on function public.set_import_class(uuid, text, uuid) to authenticated, service_role;
