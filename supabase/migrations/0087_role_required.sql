-- Security review of 0084: a person must keep at least one role. Without this, removing the last user_roles row left
-- users.role_id (the main role that is_admin()/my_kind() read) on the old value, so an admin who lost every role row
-- would still count as an admin. Now removing the last role is refused (deleting the person himself is still fine).
create or replace function public.sync_main_role() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_user uuid := coalesce(new.user_id, old.user_id); v_main uuid;
begin
  v_main := public._main_role(v_user);
  if v_main is null then
    -- the user row is gone (cascade delete) or still waiting for a role (registration): nothing to keep in step
    if exists (select 1 from public.users where id = v_user and role_id is not null) then
      raise exception 'ROLE_REQUIRED' using hint = 'يجب أن يبقى للشخص دور واحد على الأقل';
    end if;
    return null;
  end if;
  update public.users set role_id = v_main where id = v_user and role_id is distinct from v_main;
  return null;
end $$;

-- a direct write of users.role_id (older code) replaces the roles: add the new one first, then remove the others
create or replace function public.sync_user_roles() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.role_id is null then return null; end if;
  if tg_op = 'INSERT' then
    insert into public.user_roles (user_id, role_id) values (new.id, new.role_id) on conflict do nothing;
  elsif not exists (select 1 from public.user_roles where user_id = new.id and role_id = new.role_id) then
    insert into public.user_roles (user_id, role_id) values (new.id, new.role_id);
    delete from public.user_roles where user_id = new.id and role_id <> new.role_id;
  end if;
  return null;
end $$;
