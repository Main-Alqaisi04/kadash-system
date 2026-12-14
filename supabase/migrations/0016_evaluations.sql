-- Phase 7: mutual evaluation. The admin builds and approves a form, sends it as a dated cycle to an audience, and each
-- person goes self 1 → manager 1 → self 2 → manager 2. Submitted stages are never changed (append-only).

create table public.evaluation_templates (
  id               uuid primary key default gen_random_uuid(),
  name             text not null check (length(btrim(name)) between 2 and 120),
  scale            text not null default '0-10' check (scale in ('0-10', 'stars5')),
  formula          text not null default 'weighted_avg' check (formula = 'weighted_avg'),
  color_thresholds jsonb not null default '{"green_min": 80, "yellow_min": 60}'::jsonb,
  status           text not null default 'draft' check (status in ('draft', 'approved')),
  approved_at      timestamptz,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  created_by       uuid default auth.uid()
);

create table public.evaluation_criteria (
  id          uuid primary key default gen_random_uuid(),
  template_id uuid not null references public.evaluation_templates(id) on delete cascade,
  label       text not null check (length(btrim(label)) > 0),
  weight      numeric(8,2) not null check (weight > 0),
  stage       text not null default 'both' check (stage in ('1', '2', 'both')),
  sort        int not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  created_by  uuid default auth.uid()
);
create index evaluation_criteria_template_idx on public.evaluation_criteria (template_id, sort);

create table public.evaluation_cycles (
  id          uuid primary key default gen_random_uuid(),
  template_id uuid not null references public.evaluation_templates(id) on delete restrict,
  name        text not null,
  starts_on   date not null,
  ends_on     date not null,
  status      text not null default 'open' check (status in ('open', 'closed')),
  sent_at     timestamptz not null default now(),
  audience    jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  created_by  uuid default auth.uid(),
  check (ends_on >= starts_on)
);

create table public.evaluations (
  id           uuid primary key default gen_random_uuid(),
  cycle_id     uuid not null references public.evaluation_cycles(id) on delete cascade,
  employee_id  uuid not null references public.users(id) on delete cascade,
  evaluator_id uuid references public.users(id) on delete set null,
  status       text not null default 'self_1' check (status in ('self_1', 'manager_1', 'self_2', 'manager_2', 'done')),
  final_score  numeric(6,2),
  final_color  text check (final_color in ('green', 'yellow', 'red')),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  created_by   uuid default auth.uid(),
  unique (cycle_id, employee_id)
);
create index evaluations_employee_idx on public.evaluations (employee_id, status);
create index evaluations_evaluator_idx on public.evaluations (evaluator_id, status);

create table public.evaluation_stages (
  id             uuid primary key default gen_random_uuid(),
  evaluation_id  uuid not null references public.evaluations(id) on delete cascade,
  stage          text not null check (stage in ('self_1', 'manager_1', 'self_2', 'manager_2')),
  submitted_by   uuid default auth.uid() references public.users(id) on delete set null,
  scores         jsonb not null,
  comment        text,
  computed_score numeric(6,2) not null,
  submitted_at   timestamptz not null default now(),
  unique (evaluation_id, stage)
);

-- ---------------------------------------------------------------------------
-- Locks: an approved form never changes (copy it as a draft); a submitted stage never changes
-- ---------------------------------------------------------------------------
create or replace function public.lock_template() returns trigger
language plpgsql as $$
begin
  if tg_op = 'DELETE' then
    if old.status = 'approved' then raise exception 'TEMPLATE_LOCKED'; end if;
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
create trigger evaluation_templates_lock before update or delete on public.evaluation_templates
  for each row execute function public.lock_template();

create or replace function public.lock_criteria() returns trigger
language plpgsql as $$
declare v_tpl uuid := coalesce(new.template_id, old.template_id);
begin
  if exists (select 1 from public.evaluation_templates t where t.id = v_tpl and t.status = 'approved') then raise exception 'TEMPLATE_LOCKED'; end if;
  return coalesce(new, old);
end $$;
create trigger evaluation_criteria_lock before insert or update or delete on public.evaluation_criteria
  for each row execute function public.lock_criteria();

create or replace function public.stage_append_only() returns trigger
language plpgsql as $$
begin
  raise exception 'STAGE_LOCKED';
end $$;
create trigger evaluation_stages_append_only before update or delete on public.evaluation_stages
  for each row execute function public.stage_append_only();

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table public.evaluation_templates enable row level security;
alter table public.evaluation_criteria enable row level security;
alter table public.evaluation_cycles enable row level security;
alter table public.evaluations enable row level security;
alter table public.evaluation_stages enable row level security;

do $$
declare t text;
begin
  foreach t in array array['evaluation_templates', 'evaluation_criteria', 'evaluation_cycles', 'evaluations'] loop
    execute format('create trigger %I before update on public.%I for each row execute function public.set_updated_at()', t || '_updated_at', t);
  end loop;
  foreach t in array array['evaluation_templates', 'evaluation_criteria', 'evaluation_cycles', 'evaluations', 'evaluation_stages'] loop
    execute format('create trigger %I after insert or update or delete on public.%I for each row execute function public.audit_row()', t || '_audit', t);
  end loop;
end $$;

create policy eval_templates_read on public.evaluation_templates for select to authenticated using (public.is_admin() or status = 'approved');
create policy eval_templates_write on public.evaluation_templates for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy eval_criteria_read on public.evaluation_criteria for select to authenticated
  using (public.is_admin() or exists (select 1 from public.evaluation_templates t where t.id = template_id and t.status = 'approved'));
create policy eval_criteria_write on public.evaluation_criteria for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy evaluations_read on public.evaluations for select to authenticated
  using (public.is_admin() or employee_id = auth.uid() or evaluator_id = auth.uid() or public.in_my_team(employee_id));
create policy eval_cycles_read on public.evaluation_cycles for select to authenticated
  using (public.is_admin() or exists (select 1 from public.evaluations e where e.cycle_id = id));
create policy eval_stages_read on public.evaluation_stages for select to authenticated
  using (exists (select 1 from public.evaluations e where e.id = evaluation_id));

grant select on public.evaluation_templates, public.evaluation_criteria, public.evaluation_cycles, public.evaluations, public.evaluation_stages to authenticated;
grant insert, update, delete on public.evaluation_templates, public.evaluation_criteria to authenticated;
grant all on public.evaluation_templates, public.evaluation_criteria, public.evaluation_cycles, public.evaluations, public.evaluation_stages to service_role;

-- ---------------------------------------------------------------------------
-- Functions
-- ---------------------------------------------------------------------------
create or replace function public._eval_max(p_scale text) returns numeric
language sql immutable as $$ select case p_scale when 'stars5' then 5 else 10 end::numeric $$;

create or replace function public._eval_color(p_score numeric, p_scale text, p_thr jsonb) returns text
language sql immutable as $$
  select case
    when p_score / public._eval_max(p_scale) * 100 >= coalesce((p_thr ->> 'green_min')::numeric, 80) then 'green'
    when p_score / public._eval_max(p_scale) * 100 >= coalesce((p_thr ->> 'yellow_min')::numeric, 60) then 'yellow'
    else 'red' end
$$;

create or replace function public.copy_template(p_id uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_new uuid;
begin
  if not public.is_admin() then raise exception 'NOT_ALLOWED'; end if;
  insert into public.evaluation_templates (name, scale, color_thresholds)
    select name || ' (نسخة)', scale, color_thresholds from public.evaluation_templates where id = p_id returning id into v_new;
  if v_new is null then raise exception 'NOT_FOUND'; end if;
  insert into public.evaluation_criteria (template_id, label, weight, stage, sort)
    select v_new, label, weight, stage, sort from public.evaluation_criteria where template_id = p_id;
  return v_new;
end $$;

create or replace function public.send_cycle(
  p_template uuid, p_name text, p_starts date, p_ends date, p_mode text, p_include uuid[], p_exclude uuid[]
) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_cycle uuid; v_n int := 0; r record; v_eval uuid; v_late numeric;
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
    select u.id, u.full_name, (select rl.manager_id from public.reporting_lines rl join public.users m on m.id = rl.manager_id and m.is_active
                                where rl.user_id = u.id) as manager_id
      from public.users u join public.roles ro on ro.id = u.role_id
     where u.is_active and not (u.id = any (p_exclude))
       and ((p_mode = 'all_employees' and ro.kind = 'employee')
         or (p_mode = 'all_managers' and ro.kind = 'manager')
         or (p_mode = 'everyone' and ro.kind in ('employee', 'manager'))
         or u.id = any (p_include))
  loop
    insert into public.evaluations (cycle_id, employee_id, evaluator_id) values (v_cycle, r.id, coalesce(r.manager_id, auth.uid()))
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
  v_next text; v_has2 boolean; v_name text; v_late numeric; v_title text;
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
    if not (public.is_admin() or e.evaluator_id = auth.uid()) then raise exception 'NOT_ALLOWED'; end if;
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
      if e.evaluator_id is not null then
        perform public._task('evaluation', e.evaluator_id, 'evaluations', e.id, v_title || ': ' || cy.name, 'أرسل ' || v_name || ' تقييمه الذاتي (' || v_score::text || ')', v_late);
        perform public._notify(e.evaluator_id, 'info', 'evaluation_review', 'تقييم بانتظارك: ' || v_name, cy.name, '/evaluations/' || e.id);
      end if;
    else
      perform public._task('evaluation', e.employee_id, 'evaluations', e.id, 'أعد تقييم نفسك: ' || cy.name, 'اطّلع على تقييم المدير ثم أكمل المرحلة الثانية', v_late);
      perform public._notify(e.employee_id, 'info', 'evaluation_manager_done', 'أضاف مديرك تقييمه', cy.name, '/evaluations/' || e.id);
    end if;
  end if;
  return jsonb_build_object('status', v_next, 'score', v_score);
end $$;

create or replace function public.close_cycle(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'NOT_ALLOWED'; end if;
  update public.evaluation_cycles set status = 'closed' where id = p_id and status = 'open';
  if not found then raise exception 'NOT_PENDING'; end if;
  update public.tasks set status = 'cancelled', closed_at = now()
   where type = 'evaluation' and status = 'open' and ref_table = 'evaluations'
     and ref_id in (select id from public.evaluations where cycle_id = p_id and status <> 'done');
end $$;

revoke execute on function public._eval_max(text), public._eval_color(numeric, text, jsonb), public.copy_template(uuid),
  public.send_cycle(uuid, text, date, date, text, uuid[], uuid[]), public.submit_stage(uuid, jsonb, text), public.close_cycle(uuid)
  from public, anon, authenticated;
grant execute on function public.copy_template(uuid), public.send_cycle(uuid, text, date, date, text, uuid[], uuid[]),
  public.submit_stage(uuid, jsonb, text), public.close_cycle(uuid) to authenticated;
grant execute on all functions in schema public to service_role;

do $$
declare t text;
begin
  foreach t in array array['evaluations', 'evaluation_cycles'] loop
    if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
       and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

update public.app_meta set value = '7', updated_at = now() where key = 'schema_phase';
