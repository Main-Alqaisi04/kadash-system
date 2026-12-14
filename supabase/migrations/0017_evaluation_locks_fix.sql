-- Locks of 0016, refined: a submitted stage can never be updated, and is only removed together with its whole evaluation
-- (a cascade from deleting the cycle or the person). The server (service role) may remove a form together with its items.
create or replace function public.stage_append_only() returns trigger
language plpgsql as $$
begin
  if tg_op = 'DELETE' and pg_trigger_depth() > 1 then return old; end if;
  raise exception 'STAGE_LOCKED';
end $$;

create or replace function public.lock_template() returns trigger
language plpgsql as $$
begin
  if tg_op = 'DELETE' then
    if old.status = 'approved' and coalesce(auth.role(), '') <> 'service_role' then raise exception 'TEMPLATE_LOCKED'; end if;
    return old;
  end if;
  if old.status = 'approved' then raise exception 'TEMPLATE_LOCKED'; end if;
  if new.status = 'approved' then
    if not exists (select 1 from public.evaluation_criteria c where c.template_id = new.id and c.stage in ('1', 'both')) then
      raise exception 'NO_CRITERIA';
    end if;
    new.approved_at := now();
  end if;
  return new;
end $$;

create or replace function public.lock_criteria() returns trigger
language plpgsql as $$
declare v_tpl uuid := coalesce(new.template_id, old.template_id);
begin
  if tg_op = 'DELETE' and (pg_trigger_depth() > 1 or coalesce(auth.role(), '') = 'service_role') then return old; end if;
  if exists (select 1 from public.evaluation_templates t where t.id = v_tpl and t.status = 'approved') then raise exception 'TEMPLATE_LOCKED'; end if;
  return coalesce(new, old);
end $$;
