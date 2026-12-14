-- V2 B1: the group is the source of truth for items.category (kept as a text column for old screens and Excel).
create or replace function public.items_sync_group() returns trigger language plpgsql as $$
begin
  if new.group_id is not null then
    select name into new.category from public.item_groups where id = new.group_id;
  elsif new.category is not null and btrim(new.category) <> '' then
    insert into public.item_groups (name) values (btrim(new.category)) on conflict (name) do nothing;
    select id into new.group_id from public.item_groups where name = btrim(new.category);
  end if;
  return new;
end $$;
create trigger items_sync_group before insert or update of group_id, category on public.items
  for each row execute function public.items_sync_group();

create or replace function public.item_groups_rename() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.name is distinct from old.name then update public.items set category = new.name where group_id = new.id; end if;
  return new;
end $$;
create trigger item_groups_rename after update of name on public.item_groups
  for each row execute function public.item_groups_rename();
