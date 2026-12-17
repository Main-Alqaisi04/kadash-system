-- Round 2 (items 2, 3, 5): several direct managers and several departments per person.
-- reporting_lines: unique (user, manager) instead of unique (user). users.department_id stays as the main department.
-- evaluations.evaluator_ids: every manager gets the task; the first to submit closes it for the others.
-- The migration checks itself at the end (counts before = after) and rolls back otherwise.

create temp table _r2_before on commit drop as
select (select count(*) from public.reporting_lines) as lines,
       (select count(*) from public.users where department_id is not null) as depts,
       (select count(*) from public.evaluations) as evals;

alter table public.reporting_lines drop constraint reporting_lines_user_id_key;
alter table public.reporting_lines add constraint reporting_lines_user_manager_key unique (user_id, manager_id);
create index if not exists reporting_lines_user_idx on public.reporting_lines (user_id);

-- ---- departments ----
create table public.user_departments (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references public.users(id) on delete cascade,
  department_id  uuid not null references public.departments(id) on delete cascade,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  created_by     uuid default auth.uid(),
  unique (user_id, department_id)
);
create index user_departments_dept_idx on public.user_departments (department_id);
insert into public.user_departments (user_id, department_id)
select id, department_id from public.users where department_id is not null;

create or replace function public.sync_main_department() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_user uuid := coalesce(new.user_id, old.user_id);
begin
  update public.users u set department_id = (
      select ud.department_id from public.user_departments ud where ud.user_id = v_user
       order by (ud.department_id = u.department_id) desc, ud.created_at limit 1)
   where u.id = v_user
     and u.department_id is distinct from (
      select ud.department_id from public.user_departments ud where ud.user_id = v_user
       order by (ud.department_id = u.department_id) desc, ud.created_at limit 1);
  return null;
end $$;
create trigger user_departments_sync after insert or delete on public.user_departments
  for each row execute function public.sync_main_department();

-- older code writing users.department_id directly means "one department"
create or replace function public.sync_user_departments() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.department_id is null then
    if tg_op = 'UPDATE' and old.department_id is not null and not exists (select 1 from public.user_departments where user_id = new.id and department_id <> old.department_id) then
      delete from public.user_departments where user_id = new.id;
    end if;
  elsif not exists (select 1 from public.user_departments where user_id = new.id and department_id = new.department_id) then
    delete from public.user_departments where user_id = new.id;
    insert into public.user_departments (user_id, department_id) values (new.id, new.department_id);
  end if;
  return null;
end $$;
create trigger users_sync_departments after insert or update of department_id on public.users
  for each row execute function public.sync_user_departments();

create trigger user_departments_updated_at before update on public.user_departments for each row execute function public.set_updated_at();
create trigger user_departments_audit after insert or update or delete on public.user_departments for each row execute function public.audit_row();
alter table public.user_departments enable row level security;
create policy user_departments_read on public.user_departments for select to authenticated
  using (user_id = auth.uid() or public.is_admin() or public.in_my_team(user_id));
create policy user_departments_admin_write on public.user_departments for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
grant select on public.user_departments to authenticated;
grant all on public.user_departments to service_role;

-- ---- evaluations: every manager ----
alter table public.evaluations add column evaluator_ids uuid[] not null default '{}';
update public.evaluations set evaluator_ids = array[evaluator_id] where evaluator_id is not null;

drop policy evaluations_read on public.evaluations;
create policy evaluations_read on public.evaluations for select to authenticated
  using (public.is_admin() or employee_id = auth.uid() or evaluator_id = auth.uid() or auth.uid() = any (evaluator_ids)
         or public.in_my_team(employee_id));

create or replace function public.send_cycle(
  p_template uuid, p_name text, p_starts date, p_ends date, p_mode text, p_include uuid[], p_exclude uuid[]
) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_cycle uuid; v_n int := 0; r record; v_eval uuid; v_late numeric; v_ev uuid[];
begin
  if not public.is_admin() then raise exception 'NOT_ALLOWED'; end if;
  if not exists (select 1 from public.evaluation_templates where id = p_template and status = 'approved') then raise exception 'TEMPLATE_NOT_APPROVED'; end if;
  if p_mode not in ('all_employees', 'all_managers', 'everyone', 'custom') then raise exception 'INVALID_MODE'; end if;
  if coalesce(btrim(p_name), '') = '' or p_starts is null or p_ends is null or p_ends < p_starts then raise exception 'FIELDS_REQUIRED'; end if;
  p_include := coalesce(p_include, '{}'); p_exclude := coalesce(p_exclude, '{}');
  v_late := coalesce((select (value -> 'evaluation' ->> 'late')::numeric from public.settings where key = 'sla'), 168);

  insert into public.evaluation_cycles (template_id, name, starts_on, ends_on, audience)
  values (p_template, btrim(p_name), p_starts, p_ends, jsonb_build_object('mode', p_mode, 'include', to_jsonb(p_include), 'exclude', to_jsonb(p_exclude)))
  returning id into v_cycle;

  for r in
    select u.id, u.full_name
      from public.users u join public.roles ro on ro.id = u.role_id
     where u.is_active and not (u.id = any (p_exclude))
       and ((p_mode = 'all_employees' and ro.kind = 'employee')
         or (p_mode = 'all_managers' and ro.kind = 'manager')
         or (p_mode = 'everyone' and ro.kind in ('employee', 'manager'))
         or u.id = any (p_include))
  loop
    v_ev := array(select rl.manager_id from public.reporting_lines rl join public.users m on m.id = rl.manager_id and m.is_active
                   where rl.user_id = r.id order by rl.created_at);
    if coalesce(array_length(v_ev, 1), 0) = 0 then v_ev := array[auth.uid()]; end if;
    insert into public.evaluations (cycle_id, employee_id, evaluator_id, evaluator_ids) values (v_cycle, r.id, v_ev[1], v_ev)
    returning id into v_eval;
    perform public._task('evaluation', r.id, 'evaluations', v_eval, 'قيّم نفسك: ' || btrim(p_name), 'المرحلة الأولى: التقييم الذاتي', v_late);
    perform public._notify(r.id, 'info', 'evaluation_new', 'تقييم جديد: ' || btrim(p_name), 'أكمل تقييمك الذاتي قبل ' || to_char(p_ends, 'YYYY-MM-DD'), '/evaluations/' || v_eval);
    v_n := v_n + 1;
  end loop;
  if v_n = 0 then raise exception 'NO_AUDIENCE'; end if;
  return jsonb_build_object('cycle_id', v_cycle, 'count', v_n);
end $$;

create or replace function public.submit_stage(p_eval uuid, p_scores jsonb, p_comment text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  e public.evaluations%rowtype; cy public.evaluation_cycles%rowtype; t public.evaluation_templates%rowtype;
  v_round text; v_max numeric; c record; v_val numeric; v_sum numeric := 0; v_w numeric := 0; v_score numeric;
  v_next text; v_has2 boolean; v_name text; v_late numeric; v_title text; v_ev uuid;
begin
  select * into e from public.evaluations where id = p_eval for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  select * into cy from public.evaluation_cycles where id = e.cycle_id;
  select * into t from public.evaluation_templates where id = cy.template_id;
  if e.status = 'done' then raise exception 'NOT_PENDING'; end if;
  if cy.status <> 'open' then raise exception 'CYCLE_CLOSED'; end if;
  if e.status like 'self_%' then
    if e.employee_id <> auth.uid() then raise exception 'NOT_ALLOWED'; end if;
  else
    if not (public.is_admin() or e.evaluator_id = auth.uid() or auth.uid() = any (e.evaluator_ids)) then raise exception 'NOT_ALLOWED'; end if;
    -- the manager who actually evaluates is recorded; the others' tasks close below
    if auth.uid() = any (e.evaluator_ids) and e.evaluator_id is distinct from auth.uid() then
      update public.evaluations set evaluator_id = auth.uid() where id = e.id;
      e.evaluator_id := auth.uid();
    end if;
  end if;
  v_round := case when e.status in ('self_1', 'manager_1') then '1' else '2' end;
  v_max := public._eval_max(t.scale);
  if p_scores is null or jsonb_typeof(p_scores) <> 'object' then raise exception 'SCORES_REQUIRED'; end if;

  for c in select id, weight from public.evaluation_criteria where template_id = t.id and stage in (v_round, 'both') loop
    if not (p_scores ? c.id::text) then raise exception 'SCORES_REQUIRED'; end if;
    v_val := (p_scores ->> c.id::text)::numeric;
    if v_val is null or v_val < 0 or v_val > v_max then raise exception 'SCORE_OUT_OF_RANGE'; end if;
    v_sum := v_sum + v_val * c.weight; v_w := v_w + c.weight;
  end loop;
  if v_w = 0 then raise exception 'NO_CRITERIA'; end if;
  v_score := round(v_sum / v_w, 2);
  insert into public.evaluation_stages (evaluation_id, stage, scores, comment, computed_score)
  values (e.id, e.status, p_scores, nullif(btrim(p_comment), ''), v_score);

  v_has2 := exists (select 1 from public.evaluation_criteria where template_id = t.id and stage in ('2', 'both'));
  v_next := case e.status when 'self_1' then 'manager_1' when 'manager_1' then case when v_has2 then 'self_2' else 'done' end
                          when 'self_2' then 'manager_2' else 'done' end;
  update public.tasks set status = 'done', closed_at = now() where ref_table = 'evaluations' and ref_id = e.id and type = 'evaluation' and status = 'open';
  select full_name into v_name from public.users where id = e.employee_id;
  v_late := coalesce((select (value -> 'evaluation' ->> 'late')::numeric from public.settings where key = 'sla'), 168);

  if v_next = 'done' then
    update public.evaluations set status = 'done', final_score = v_score, final_color = public._eval_color(v_score, t.scale, t.color_thresholds) where id = e.id;
    perform public._notify(e.employee_id, 'info', 'evaluation_done', 'اكتمل تقييمك: ' || cy.name, 'النتيجة النهائية ' || v_score::text, '/evaluations/' || e.id);
  else
    update public.evaluations set status = v_next where id = e.id;
    if v_next = 'manager_1' or v_next = 'manager_2' then
      v_title := case v_next when 'manager_1' then 'قيّم ' else 'التقييم النهائي لـ ' end || v_name;
      foreach v_ev in array (case when coalesce(array_length(e.evaluator_ids, 1), 0) > 0 then e.evaluator_ids else array[e.evaluator_id] end) loop
      if v_ev is not null then
        perform public._task('evaluation', v_ev, 'evaluations', e.id, v_title || ': ' || cy.name, 'أرسل ' || v_name || ' تقييمه الذاتي (' || v_score::text || ')', v_late);
        perform public._notify(v_ev, 'info', 'evaluation_review', 'تقييم بانتظارك: ' || v_name, cy.name, '/evaluations/' || e.id);
      end if;
      end loop;
    else
      perform public._task('evaluation', e.employee_id, 'evaluations', e.id, 'أعد تقييم نفسك: ' || cy.name, 'اطّلع على تقييم المدير ثم أكمل المرحلة الثانية', v_late);
      perform public._notify(e.employee_id, 'info', 'evaluation_manager_done', 'أضاف مديرك تقييمه', cy.name, '/evaluations/' || e.id);
    end if;
  end if;
  return jsonb_build_object('status', v_next, 'score', v_score);
end $$;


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
    'role_name', public._role_names(u.id),
    'role_ids', (select jsonb_agg(ur.role_id) from public.user_roles ur where ur.user_id = u.id),
    'department_ids', (select jsonb_agg(ud.department_id) from public.user_departments ud where ud.user_id = u.id),
    'role_keys', (select jsonb_agg(ro.key) from public.user_roles ur join public.roles ro on ro.id = ur.role_id where ur.user_id = u.id),
    'kind', r.kind,
    'department', (select string_agg(d.name, '، ' order by d.name) from public.user_departments ud
                    join public.departments d on d.id = ud.department_id where ud.user_id = u.id),
    'manager_name', (select string_agg(m.full_name, '، ' order by m.full_name) from public.reporting_lines rl
                      join public.users m on m.id = rl.manager_id where rl.user_id = u.id),
    'session_ok', exists (select 1 from auth.sessions s
                           where s.id = nullif(auth.jwt() ->> 'session_id', '')::uuid and s.user_id = u.id),
    'role_screens', coalesce((select jsonb_object_agg(x.screen_key, x.visible) from (
                                select rs.screen_key, bool_or(rs.visible) as visible from public.role_screens rs
                                  join public.user_roles ur on ur.role_id = rs.role_id where ur.user_id = u.id
                                 group by rs.screen_key) x), '{}'::jsonb),
    'role_placement', coalesce((select jsonb_object_agg(x.screen_key, x.placement) from (
                                select distinct on (rs.screen_key) rs.screen_key, rs.placement from public.role_screens rs
                                  join public.user_roles ur on ur.role_id = rs.role_id
                                  join public.roles ro on ro.id = rs.role_id
                                 where ur.user_id = u.id
                                 order by rs.screen_key, rs.visible desc, (rs.role_id = u.role_id) desc, ro.sort) x), '{}'::jsonb),
    'user_screens', coalesce((select jsonb_agg(jsonb_build_object('key', us.screen_key, 'visible', us.visible,
                                                                  'sort', us.sort_order, 'placement', us.placement))
                                from public.user_screens us where us.user_id = u.id), '[]'::jsonb),
    'role_order', coalesce((select jsonb_object_agg(x.screen_key, x.o) from (
                              select rs.screen_key, min(rs.sort_order) as o from public.role_screens rs
                                join public.user_roles ur on ur.role_id = rs.role_id
                               where ur.user_id = u.id and rs.sort_order is not null group by rs.screen_key) x), '{}'::jsonb),
    'prefs', (select to_jsonb(p) from public.user_prefs p where p.user_id = u.id),
    'labels', coalesce((select st.value from public.settings st where st.key = 'labels'), '{}'::jsonb),
    'dash_default', coalesce((select st.value -> r.key from public.settings st where st.key = 'dashboard_defaults'),
                                 (select st.value -> '*' from public.settings st where st.key = 'dashboard_defaults'), '{}'::jsonb),
    'nav_mode', r.nav_mode,
    'is_keeper', exists (select 1 from public.warehouse_keepers k where k.user_id = u.id) or exists (select 1 from public.warehouses w where w.keeper_id = u.id),
    'role_perms', coalesce((select jsonb_agg(distinct rp.permission_key) from public.role_permissions rp
                             join public.user_roles ur on ur.role_id = rp.role_id where ur.user_id = u.id), '[]'::jsonb),
    'user_perms', coalesce((select jsonb_object_agg(o.permission_key, o.granted)
                             from public.user_permission_overrides o where o.user_id = u.id), '{}'::jsonb)
  ) end
  from (select auth.uid() as uid) me
  left join public.users u on u.id = me.uid
  left join public.roles r on r.id = u.role_id
$$;


-- self-check: nothing was lost
do $$
declare b record;
begin
  select * into b from _r2_before;
  if (select count(*) from public.reporting_lines) <> b.lines then raise exception 'MIGRATION_CHECK: reporting_lines'; end if;
  if (select count(*) from public.user_departments) <> b.depts then raise exception 'MIGRATION_CHECK: departments'; end if;
  if (select count(*) from public.evaluations) <> b.evals then raise exception 'MIGRATION_CHECK: evaluations'; end if;
  if exists (select 1 from public.users u where not exists (select 1 from public.user_roles ur where ur.user_id = u.id and ur.role_id = u.role_id)) then
    raise exception 'MIGRATION_CHECK: roles';
  end if;
end $$;
