-- 0019 declared a boolean for ROW_COUNT; fix.
create or replace function public.sla_check() returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  t public.tasks%rowtype; v_key text; v_warn numeric; v_late numeric; v_age numeric; v_level text;
  v_new int; v_warned int := 0; v_overdue int := 0; r uuid;
begin
  for t in select * from public.tasks where status = 'open' loop
    v_key := case t.type when 'receive' then 'handover' when 'deliver' then 'handover' when 'return' then 'custody_open'
                         when 'request' then 'material_request' else t.type end;
    select coalesce((value -> v_key ->> 'warn')::numeric, 24), coalesce((value -> v_key ->> 'late')::numeric, 72)
      into v_warn, v_late from public.settings where key = 'sla';
    v_warn := coalesce(v_warn, 24); v_late := coalesce(v_late, 72);
    v_age := extract(epoch from now() - t.created_at) / 3600;
    v_level := case when (t.due_at is not null and t.due_at < now()) or v_age >= v_late then 'late'
                    when v_age >= v_warn then 'warn' else 'ok' end;
    if v_level <> t.level then update public.tasks set level = v_level where id = t.id; end if;
    if v_level = 'ok' then continue; end if;
    insert into public.sla_marks (task_id, level) values (t.id, v_level) on conflict do nothing;
    get diagnostics v_new = row_count;
    if v_new = 0 then continue; end if;
    if v_level = 'warn' then
      perform public._notify(t.assignee_id, 'info', 'sla_warn', 'مهمة معلقة: ' || t.title, 'مضى على هذه المهمة وقت أطول من المعتاد.', '/tasks');
      v_warned := v_warned + 1;
    else
      perform public._notify(t.assignee_id, 'urgent', 'sla_late', 'مهمة متأخرة: ' || t.title, 'تجاوزت المدة المحددة.', '/tasks');
      for r in select rl.manager_id from public.reporting_lines rl where rl.user_id = t.assignee_id
               union select u.id from public.users u join public.roles ro on ro.id = u.role_id where ro.kind = 'admin' and u.is_active loop
        if r <> t.assignee_id then
          perform public._notify(r, 'urgent', 'sla_late', 'مهمة متأخرة: ' || t.title, 'تجاوزت المدة المحددة ولم تُنجز بعد.', '/team');
        end if;
      end loop;
      v_overdue := v_overdue + 1;
    end if;
  end loop;
  -- release held pushes (quiet hours ended)
  if exists (select 1 from public.notifications where pushed_at is null and push_due_at <= now()) then
    perform public._push_kick(null);
  end if;
  return jsonb_build_object('warned', v_warned, 'overdue', v_overdue);
end $$;
