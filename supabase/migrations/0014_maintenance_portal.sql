-- Phases 6 + 11: maintenance tickets (internal cycle) and the public customer portal.
-- The portal has no login: its pages run on the server with the service role after validation, and the
-- public-side functions below are executable by service_role only. Everything else goes through RLS.

-- ---------------------------------------------------------------------------
-- Portal links: one active link at a time (the token itself is never stored, only its hash)
-- ---------------------------------------------------------------------------
create table public.portal_links (
  id          uuid primary key default gen_random_uuid(),
  token_hash  text not null unique,
  active      boolean not null default true,
  created_by  uuid default auth.uid(),
  created_at  timestamptz not null default now(),
  revoked_at  timestamptz
);
create unique index portal_links_one_active on public.portal_links (active) where active;

create table public.portal_submissions (
  id           uuid primary key default gen_random_uuid(),
  link_id      uuid references public.portal_links(id) on delete set null,
  kind         text not null check (kind in ('apartment_rating', 'maintenance_request', 'maintenance_rating', 'track')),
  ip_hash      text,
  device_hash  text,
  created_at   timestamptz not null default now()
);
create index portal_submissions_ip_idx on public.portal_submissions (ip_hash, created_at);
create index portal_submissions_dev_idx on public.portal_submissions (device_hash, created_at);

-- ---------------------------------------------------------------------------
-- Tickets
-- ---------------------------------------------------------------------------
create table public.maintenance_tickets (
  id               uuid primary key default gen_random_uuid(),
  ticket_no        text not null unique,
  source           text not null check (source in ('portal', 'internal')),
  requester_name   text,
  requester_phone  text,
  requester_id     uuid references public.users(id) on delete set null,
  project_id       uuid references public.projects(id) on delete set null,
  apartment_no_text text,
  address_text     text,
  apartment_id     uuid references public.apartments(id) on delete set null,
  match_status     text not null default 'unmatched' check (match_status in ('matched', 'unmatched', 'linked')),
  problem_type     text not null,
  description      text not null,
  priority         text not null default 'normal' check (priority in ('normal', 'urgent')),
  status           text not null default 'new' check (status in ('new', 'assigned', 'in_progress', 'done', 'closed')),
  manager_notes    text,
  assigned_to      uuid references public.users(id) on delete set null,
  assigned_at      timestamptz,
  due_at           timestamptz,
  arrived_at       timestamptz,
  completed_at     timestamptz,
  work_summary     text,
  feedback_token   text not null unique default replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''),
  link_id          uuid references public.portal_links(id) on delete set null,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  created_by       uuid default auth.uid()
);
create index maintenance_tickets_status_idx on public.maintenance_tickets (status, created_at desc);
create index maintenance_tickets_assignee_idx on public.maintenance_tickets (assigned_to, status);

create table public.ticket_events (
  id         uuid primary key default gen_random_uuid(),
  ticket_id  uuid not null references public.maintenance_tickets(id) on delete cascade,
  actor_id   uuid references public.users(id) on delete set null,
  event      text not null,
  note       text,
  created_at timestamptz not null default now()
);
create index ticket_events_ticket_idx on public.ticket_events (ticket_id, created_at);

create table public.ticket_photos (
  id         uuid primary key default gen_random_uuid(),
  ticket_id  uuid not null references public.maintenance_tickets(id) on delete cascade,
  kind       text not null check (kind in ('customer', 'before', 'after')),
  path       text not null,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create index ticket_photos_ticket_idx on public.ticket_photos (ticket_id);

alter table public.transfers add column if not exists ticket_id uuid references public.maintenance_tickets(id);

-- ---------------------------------------------------------------------------
-- Customer feedback (apartment rating and per-ticket maintenance rating)
-- ---------------------------------------------------------------------------
create table public.feedback_criteria (
  id         uuid primary key default gen_random_uuid(),
  kind       text not null check (kind in ('apartment', 'maintenance')),
  label      text not null,
  sort       int not null default 0,
  active     boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.customer_feedback (
  id                uuid primary key default gen_random_uuid(),
  kind              text not null check (kind in ('apartment', 'maintenance')),
  name              text,
  phone             text,
  project_id        uuid references public.projects(id) on delete set null,
  apartment_no_text text,
  address_text      text,
  apartment_id      uuid references public.apartments(id) on delete set null,
  match_status      text not null default 'unmatched' check (match_status in ('matched', 'unmatched', 'linked')),
  ticket_id         uuid references public.maintenance_tickets(id) on delete set null,
  satisfied         boolean not null,
  answers           jsonb not null default '[]'::jsonb,
  notes             text,
  link_id           uuid references public.portal_links(id) on delete set null,
  is_read           boolean not null default false,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
create index customer_feedback_kind_idx on public.customer_feedback (kind, created_at desc);
create unique index customer_feedback_one_per_ticket on public.customer_feedback (ticket_id) where kind = 'maintenance';

insert into public.feedback_criteria (kind, label, sort) values
  ('apartment', 'جودة التشطيب', 1), ('apartment', 'نظافة الشقة عند التسليم', 2), ('apartment', 'الالتزام بموعد التسليم', 3),
  ('apartment', 'تعامل فريق المبيعات والتسليم', 4), ('apartment', 'جودة التمديدات والأجهزة', 5),
  ('maintenance', 'سرعة الاستجابة', 1), ('maintenance', 'جودة الإصلاح', 2), ('maintenance', 'نظافة الموقع بعد العمل', 3);

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table public.portal_links enable row level security;
alter table public.portal_submissions enable row level security;
alter table public.maintenance_tickets enable row level security;
alter table public.ticket_events enable row level security;
alter table public.ticket_photos enable row level security;
alter table public.feedback_criteria enable row level security;
alter table public.customer_feedback enable row level security;

do $$
declare t text;
begin
  foreach t in array array['maintenance_tickets', 'feedback_criteria', 'customer_feedback'] loop
    execute format('create trigger %I before update on public.%I for each row execute function public.set_updated_at()', t || '_updated_at', t);
  end loop;
  foreach t in array array['maintenance_tickets', 'ticket_events', 'ticket_photos', 'feedback_criteria', 'customer_feedback', 'portal_links'] loop
    execute format('create trigger %I after insert or update or delete on public.%I for each row execute function public.audit_row()', t || '_audit', t);
  end loop;
end $$;

-- Admin; maintenance staff (view); the technician it is assigned to; the employee who filed it.
create or replace function public.can_see_ticket(p_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_admin() or public.has_perm('maintenance.view') or exists (
    select 1 from public.maintenance_tickets t
     where t.id = p_id and (t.assigned_to = auth.uid() or t.requester_id = auth.uid()))
$$;

create policy tickets_read on public.maintenance_tickets for select to authenticated using (public.can_see_ticket(id));
create policy ticket_events_read on public.ticket_events for select to authenticated using (public.can_see_ticket(ticket_id));
create policy ticket_photos_read on public.ticket_photos for select to authenticated using (public.can_see_ticket(ticket_id));
create policy criteria_read on public.feedback_criteria for select to authenticated using (true);
create policy criteria_write on public.feedback_criteria for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy feedback_read on public.customer_feedback for select to authenticated using (public.has_perm('customers.view'));
create policy links_admin on public.portal_links for select to authenticated using (public.is_admin());
create policy submissions_admin on public.portal_submissions for select to authenticated using (public.is_admin());

grant select on public.maintenance_tickets, public.ticket_events, public.ticket_photos, public.feedback_criteria,
  public.customer_feedback, public.portal_links, public.portal_submissions to authenticated;
grant insert, update, delete on public.feedback_criteria to authenticated;
grant all on public.maintenance_tickets, public.ticket_events, public.ticket_photos, public.feedback_criteria,
  public.customer_feedback, public.portal_links, public.portal_submissions to service_role;

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------
create or replace function public._digits(p text) returns text
language sql immutable as $$ select right(regexp_replace(translate(coalesce(p, ''), '٠١٢٣٤٥٦٧٨٩', '0123456789'), '[^0-9]', '', 'g'), 9) $$;

-- Admins and everyone whose role may edit maintenance (the maintenance managers).
create or replace function public._maintenance_recipients() returns setof uuid
language sql stable security definer set search_path = public as $$
  select distinct u.id from public.users u join public.roles r on r.id = u.role_id
   where u.is_active and (r.kind = 'admin' or exists (
     select 1 from public.role_permissions rp where rp.role_id = u.role_id and rp.permission_key = 'maintenance.edit'))
$$;

create or replace function public._sla_late(p_key text, p_default numeric) returns numeric
language sql stable security definer set search_path = public as $$
  select coalesce((select (value -> p_key ->> 'late')::numeric from public.settings where key = 'sla'), p_default)
$$;

-- project + apartment number → apartment id (only when exactly one apartment matches)
create or replace function public._match_apartment(p_project uuid, p_no text) returns uuid
language sql stable security definer set search_path = public as $$
  select case when count(*) = 1 then (array_agg(a.id))[1] end
    from public.apartments a join public.floors f on f.id = a.floor_id join public.buildings b on b.id = f.building_id
   where b.project_id = p_project and lower(btrim(a.number)) = lower(btrim(coalesce(p_no, '')))
$$;

create or replace function public._ticket_event(p_ticket uuid, p_event text, p_note text) returns void
language sql security definer set search_path = public as $$
  insert into public.ticket_events (ticket_id, actor_id, event, note) values (p_ticket, auth.uid(), p_event, p_note)
$$;

-- ---------------------------------------------------------------------------
-- Public-side functions (service role only; the server validates the link, the captcha and the form first)
-- ---------------------------------------------------------------------------
create or replace function public._portal_check_limit(p_link uuid, p_kind text, p_ip text, p_device text, p_limit int)
returns void language plpgsql security definer set search_path = public as $$
declare v_n int;
begin
  select count(*) into v_n from public.portal_submissions s
   where s.created_at > now() - interval '24 hours' and s.kind = p_kind
     and ((p_ip is not null and s.ip_hash = p_ip) or (p_device is not null and s.device_hash = p_device));
  if v_n >= p_limit then raise exception 'DAILY_LIMIT'; end if;
  insert into public.portal_submissions (link_id, kind, ip_hash, device_hash) values (p_link, p_kind, p_ip, p_device);
end $$;

create or replace function public.portal_submit_ticket(
  p_link uuid, p_name text, p_phone text, p_project uuid, p_apt_no text, p_address text,
  p_problem text, p_desc text, p_ip text, p_device text
) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_set jsonb := coalesce((select value from public.settings where key = 'maintenance'), '{}'::jsonb);
  v_apt uuid; v_id uuid; v_no text; v_token text; r uuid; v_late numeric := public._sla_late('maintenance', 48);
begin
  if not exists (select 1 from public.portal_links where id = p_link and active) then raise exception 'LINK_INVALID'; end if;
  if length(public._digits(p_phone)) < 7 then raise exception 'PHONE_REQUIRED'; end if;
  if coalesce(btrim(p_name), '') = '' or coalesce(btrim(p_desc), '') = '' or coalesce(btrim(p_problem), '') = '' then raise exception 'FIELDS_REQUIRED'; end if;
  if not exists (select 1 from public.projects where id = p_project and status = 'active') then raise exception 'FIELDS_REQUIRED'; end if;
  perform public._portal_check_limit(p_link, 'maintenance_request', p_ip, p_device, coalesce((v_set ->> 'portal_daily_limit')::int, 5));
  v_apt := public._match_apartment(p_project, p_apt_no);
  v_no := public.next_doc_no('TKT');
  insert into public.maintenance_tickets (ticket_no, source, requester_name, requester_phone, project_id, apartment_no_text, address_text,
         apartment_id, match_status, problem_type, description, due_at, link_id)
  values (v_no, 'portal', btrim(p_name), btrim(p_phone), p_project, nullif(btrim(p_apt_no), ''), nullif(btrim(p_address), ''),
          v_apt, case when v_apt is null then 'unmatched' else 'matched' end, btrim(p_problem), btrim(p_desc),
          now() + make_interval(secs => (v_late * 3600)::int), p_link)
  returning id, feedback_token into v_id, v_token;
  insert into public.ticket_events (ticket_id, event, note) values (v_id, 'created', 'طلب من بوابة الزبون');
  foreach r in array coalesce((select array_agg(x) from public._maintenance_recipients() x), '{}'::uuid[]) loop
    perform public._notify(r, 'info', 'ticket_new', 'طلب صيانة جديد ' || v_no, btrim(p_problem) || ' · ' || btrim(p_name)
           || case when v_apt is null then ' · شقة غير مطابقة' else '' end, '/maintenance/' || v_id);
  end loop;
  return jsonb_build_object('id', v_id, 'ticket_no', v_no, 'matched', v_apt is not null);
end $$;

create or replace function public.portal_submit_feedback(
  p_link uuid, p_name text, p_phone text, p_project uuid, p_apt_no text, p_address text,
  p_satisfied boolean, p_answers jsonb, p_notes text, p_ip text, p_device text
) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_set jsonb := coalesce((select value from public.settings where key = 'maintenance'), '{}'::jsonb);
  v_apt uuid; v_id uuid; r uuid;
begin
  if not exists (select 1 from public.portal_links where id = p_link and active) then raise exception 'LINK_INVALID'; end if;
  if length(public._digits(p_phone)) < 7 then raise exception 'PHONE_REQUIRED'; end if;
  if coalesce(btrim(p_name), '') = '' or p_satisfied is null then raise exception 'FIELDS_REQUIRED'; end if;
  if not exists (select 1 from public.projects where id = p_project and status = 'active') then raise exception 'FIELDS_REQUIRED'; end if;
  perform public._portal_check_limit(p_link, 'apartment_rating', p_ip, p_device, coalesce((v_set ->> 'portal_daily_limit')::int, 5));
  v_apt := public._match_apartment(p_project, p_apt_no);
  insert into public.customer_feedback (kind, name, phone, project_id, apartment_no_text, address_text, apartment_id, match_status,
         satisfied, answers, notes, link_id)
  values ('apartment', btrim(p_name), btrim(p_phone), p_project, nullif(btrim(p_apt_no), ''), nullif(btrim(p_address), ''), v_apt,
          case when v_apt is null then 'unmatched' else 'matched' end, p_satisfied, coalesce(p_answers, '[]'::jsonb), nullif(btrim(p_notes), ''), p_link)
  returning id into v_id;
  if not p_satisfied then
    foreach r in array coalesce((select array_agg(x) from public._maintenance_recipients() x), '{}'::uuid[]) loop
      perform public._notify(r, 'urgent', 'feedback_unhappy', 'تقييم شقة: غير راضٍ', btrim(p_name) || case when v_apt is null then ' · شقة غير مطابقة' else '' end, '/customers/ratings');
    end loop;
  end if;
  return jsonb_build_object('id', v_id);
end $$;

create or replace function public.portal_submit_ticket_feedback(
  p_token text, p_satisfied boolean, p_answers jsonb, p_notes text, p_ip text, p_device text
) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_set jsonb := coalesce((select value from public.settings where key = 'maintenance'), '{}'::jsonb);
  t public.maintenance_tickets%rowtype; v_id uuid; r uuid;
begin
  select * into t from public.maintenance_tickets where feedback_token = p_token;
  if not found then raise exception 'LINK_INVALID'; end if;
  if t.status not in ('done', 'closed') then raise exception 'NOT_PENDING'; end if;
  if exists (select 1 from public.customer_feedback where ticket_id = t.id and kind = 'maintenance') then raise exception 'ALREADY_RATED'; end if;
  if p_satisfied is null then raise exception 'FIELDS_REQUIRED'; end if;
  perform public._portal_check_limit(t.link_id, 'maintenance_rating', p_ip, p_device, coalesce((v_set ->> 'portal_daily_limit')::int, 5) * 2);
  insert into public.customer_feedback (kind, name, phone, project_id, apartment_no_text, address_text, apartment_id, match_status,
         ticket_id, satisfied, answers, notes, link_id)
  values ('maintenance', t.requester_name, t.requester_phone, t.project_id, t.apartment_no_text, t.address_text, t.apartment_id, t.match_status,
          t.id, p_satisfied, coalesce(p_answers, '[]'::jsonb), nullif(btrim(p_notes), ''), t.link_id)
  returning id into v_id;
  insert into public.ticket_events (ticket_id, event, note) values (t.id, 'rated', case when p_satisfied then 'راضٍ' else 'غير راضٍ' end);
  if not p_satisfied then
    foreach r in array coalesce((select array_agg(x) from public._maintenance_recipients() x), '{}'::uuid[]) loop
      perform public._notify(r, 'urgent', 'feedback_unhappy', 'تقييم صيانة: غير راضٍ ' || t.ticket_no, coalesce(t.requester_name, ''), '/maintenance/' || t.id);
    end loop;
  end if;
  return jsonb_build_object('id', v_id);
end $$;

-- Tracking by ticket number + phone: returns only the status line, never the other customers' data.
create or replace function public.portal_track(p_link uuid, p_ticket_no text, p_phone text, p_ip text, p_device text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare t public.maintenance_tickets%rowtype;
begin
  perform public._portal_check_limit(p_link, 'track', p_ip, p_device, 30);
  select * into t from public.maintenance_tickets
   where upper(ticket_no) = upper(btrim(p_ticket_no)) and public._digits(requester_phone) = public._digits(p_phone) and source = 'portal';
  if not found then return null; end if;
  return jsonb_build_object('ticket_no', t.ticket_no, 'status', t.status, 'problem_type', t.problem_type,
    'created_at', t.created_at, 'assigned_at', t.assigned_at, 'arrived_at', t.arrived_at, 'completed_at', t.completed_at,
    'feedback_token', case when t.status in ('done', 'closed') then t.feedback_token end,
    'rated', exists (select 1 from public.customer_feedback f where f.ticket_id = t.id and f.kind = 'maintenance'));
end $$;

-- ---------------------------------------------------------------------------
-- Internal functions (signed-in users; each one re-checks who may do it)
-- ---------------------------------------------------------------------------
create or replace function public.create_internal_ticket(
  p_project uuid, p_apartment uuid, p_apt_no text, p_address text, p_problem text, p_desc text, p_urgent boolean default false
) returns jsonb language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_no text; v_name text; v_apt uuid := p_apartment; v_proj uuid := p_project; r uuid; v_late numeric := public._sla_late('maintenance', 48);
begin
  if not (public.is_admin() or public.has_perm('maintenance.view') or public.is_project_staff()) then raise exception 'NOT_ALLOWED'; end if;
  if coalesce(btrim(p_problem), '') = '' or coalesce(btrim(p_desc), '') = '' then raise exception 'FIELDS_REQUIRED'; end if;
  if v_apt is not null then
    select b.project_id into v_proj from public.apartments a join public.floors f on f.id = a.floor_id join public.buildings b on b.id = f.building_id where a.id = v_apt;
    if v_proj is null then raise exception 'NOT_FOUND'; end if;
  elsif v_proj is not null then
    v_apt := public._match_apartment(v_proj, p_apt_no);
  end if;
  select full_name into v_name from public.users where id = auth.uid();
  v_no := public.next_doc_no('TKT');
  insert into public.maintenance_tickets (ticket_no, source, requester_name, requester_id, project_id, apartment_no_text, address_text,
         apartment_id, match_status, problem_type, description, priority, due_at)
  values (v_no, 'internal', v_name, auth.uid(), v_proj, nullif(btrim(p_apt_no), ''), nullif(btrim(p_address), ''), v_apt,
          case when v_apt is null then 'unmatched' else 'matched' end, btrim(p_problem), btrim(p_desc),
          case when p_urgent then 'urgent' else 'normal' end, now() + make_interval(secs => (v_late * 3600)::int))
  returning id into v_id;
  perform public._ticket_event(v_id, 'created', 'طلب داخلي من ' || v_name);
  foreach r in array coalesce((select array_agg(x) from public._maintenance_recipients() x), '{}'::uuid[]) loop
    if r <> auth.uid() then
      perform public._notify(r, case when p_urgent then 'urgent' else 'info' end, 'ticket_new', 'طلب صيانة داخلي ' || v_no, btrim(p_problem), '/maintenance/' || v_id);
    end if;
  end loop;
  return jsonb_build_object('id', v_id, 'ticket_no', v_no);
end $$;

create or replace function public.staff_list(p_all boolean) returns table (id uuid, full_name text, role_name text)
language plpgsql stable security definer set search_path = public as $$
begin
  if not (public.is_admin() or public.has_perm('maintenance.edit')) then raise exception 'NOT_ALLOWED'; end if;
  return query select u.id, u.full_name, r.name_ar from public.users u join public.roles r on r.id = u.role_id
                where u.is_active and (p_all or r.key = 'maintenance_tech') order by u.full_name;
end $$;

create or replace function public.assign_ticket(p_id uuid, p_user uuid, p_notes text, p_due timestamptz default null) returns void
language plpgsql security definer set search_path = public as $$
declare t public.maintenance_tickets%rowtype; v_name text; v_title text; v_late numeric := public._sla_late('maintenance', 48);
begin
  if not (public.is_admin() or public.has_perm('maintenance.edit')) then raise exception 'NOT_ALLOWED'; end if;
  select * into t from public.maintenance_tickets where id = p_id for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if t.status not in ('new', 'assigned') then raise exception 'NOT_PENDING'; end if;
  select full_name into v_name from public.users where id = p_user and is_active;
  if v_name is null then raise exception 'NOT_FOUND'; end if;
  update public.tasks set status = 'cancelled', closed_at = now()
   where ref_table = 'maintenance_tickets' and ref_id = p_id and type = 'maintenance' and status = 'open';
  update public.maintenance_tickets set status = 'assigned', assigned_to = p_user, assigned_at = now(),
         manager_notes = coalesce(nullif(btrim(p_notes), ''), manager_notes),
         due_at = coalesce(p_due, now() + make_interval(secs => (v_late * 3600)::int)) where id = p_id;
  v_title := 'صيانة ' || t.ticket_no || ': ' || t.problem_type;
  perform public._task('maintenance', p_user, 'maintenance_tickets', p_id, v_title,
                       coalesce(nullif(btrim(p_notes), ''), t.description), v_late);
  perform public._notify(p_user, 'info', 'ticket_assigned', 'أُسندت لك مهمة صيانة ' || t.ticket_no, t.problem_type, '/maintenance/jobs');
  perform public._ticket_event(p_id, 'assigned', 'أُسند إلى ' || v_name);
end $$;

create or replace function public.link_ticket_apartment(p_id uuid, p_apartment uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_proj uuid;
begin
  if not (public.is_admin() or public.has_perm('maintenance.edit') or public.has_perm('customers.edit')) then raise exception 'NOT_ALLOWED'; end if;
  select b.project_id into v_proj from public.apartments a join public.floors f on f.id = a.floor_id join public.buildings b on b.id = f.building_id where a.id = p_apartment;
  if v_proj is null then raise exception 'NOT_FOUND'; end if;
  update public.maintenance_tickets set apartment_id = p_apartment, project_id = v_proj, match_status = 'linked' where id = p_id;
  if not found then raise exception 'NOT_FOUND'; end if;
  update public.customer_feedback set apartment_id = p_apartment, project_id = v_proj, match_status = 'linked' where ticket_id = p_id;
  perform public._ticket_event(p_id, 'linked', 'ربط يدوي بالشقة');
end $$;

create or replace function public.link_feedback_apartment(p_id uuid, p_apartment uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_proj uuid;
begin
  if not (public.is_admin() or public.has_perm('customers.edit')) then raise exception 'NOT_ALLOWED'; end if;
  select b.project_id into v_proj from public.apartments a join public.floors f on f.id = a.floor_id join public.buildings b on b.id = f.building_id where a.id = p_apartment;
  if v_proj is null then raise exception 'NOT_FOUND'; end if;
  update public.customer_feedback set apartment_id = p_apartment, project_id = v_proj, match_status = 'linked' where id = p_id;
  if not found then raise exception 'NOT_FOUND'; end if;
end $$;

create or replace function public.mark_feedback_read(p_ids uuid[]) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not (public.is_admin() or public.has_perm('customers.view')) then raise exception 'NOT_ALLOWED'; end if;
  update public.customer_feedback set is_read = true where id = any (p_ids);
end $$;

create or replace function public.start_ticket(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare t public.maintenance_tickets%rowtype;
begin
  select * into t from public.maintenance_tickets where id = p_id for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if not (public.is_admin() or t.assigned_to = auth.uid()) then raise exception 'NOT_ALLOWED'; end if;
  if t.status <> 'assigned' then raise exception 'NOT_PENDING'; end if;
  update public.maintenance_tickets set status = 'in_progress', arrived_at = now() where id = p_id;
  perform public._ticket_event(p_id, 'started', 'وصل الفني وبدأ الصيانة');
end $$;

create or replace function public.add_ticket_photo(p_id uuid, p_kind text, p_path text) returns void
language plpgsql security definer set search_path = public as $$
declare t public.maintenance_tickets%rowtype;
begin
  select * into t from public.maintenance_tickets where id = p_id;
  if not found then raise exception 'NOT_FOUND'; end if;
  if p_kind not in ('before', 'after') then raise exception 'INVALID_KIND'; end if;
  if not (public.is_admin() or t.assigned_to = auth.uid()) then raise exception 'NOT_ALLOWED'; end if;
  if t.status <> 'in_progress' then raise exception 'NOT_PENDING'; end if;
  insert into public.ticket_photos (ticket_id, kind, path) values (p_id, p_kind, p_path);
end $$;

create or replace function public.complete_ticket(p_id uuid, p_summary text, p_materials jsonb default '[]') returns jsonb
language plpgsql security definer set search_path = public as $$
declare t public.maintenance_tickets%rowtype; v_holder uuid; v_tid uuid; r uuid;
begin
  select * into t from public.maintenance_tickets where id = p_id for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if not (public.is_admin() or t.assigned_to = auth.uid()) then raise exception 'NOT_ALLOWED'; end if;
  if t.status <> 'in_progress' then raise exception 'NOT_PENDING'; end if;
  if coalesce(btrim(p_summary), '') = '' then raise exception 'NOTE_REQUIRED'; end if;
  if not exists (select 1 from public.ticket_photos where ticket_id = p_id and kind = 'before')
     or not exists (select 1 from public.ticket_photos where ticket_id = p_id and kind = 'after') then
    raise exception 'PHOTOS_REQUIRED';
  end if;
  if p_materials is not null and jsonb_typeof(p_materials) = 'array' and jsonb_array_length(p_materials) > 0 then
    if exists (select 1 from jsonb_array_elements(p_materials) x join public.items i on i.id = (x ->> 'item_id')::uuid where i.item_class <> 'consumable') then
      raise exception 'ASSET_NOT_CONSUMABLE';
    end if;
    v_holder := public.holder_for('user', coalesce(t.assigned_to, auth.uid()), null);
    v_tid := public._new_transfer('consume', v_holder, null, auth.uid(), null, null, 'confirmed', 'صيانة ' || t.ticket_no, null, p_materials);
    update public.transfers set ticket_id = p_id where id = v_tid;
  end if;
  update public.maintenance_tickets set status = 'done', completed_at = now(), work_summary = btrim(p_summary) where id = p_id;
  update public.tasks set status = 'done', closed_at = now()
   where ref_table = 'maintenance_tickets' and ref_id = p_id and type = 'maintenance' and status = 'open';
  perform public._ticket_event(p_id, 'done', btrim(p_summary));
  foreach r in array coalesce((select array_agg(x) from public._maintenance_recipients() x), '{}'::uuid[]) loop
    perform public._notify(r, 'info', 'ticket_done', 'تمت الصيانة ' || t.ticket_no, t.problem_type || ' — أرسل رابط التقييم للزبون', '/maintenance/' || p_id);
  end loop;
  return jsonb_build_object('ticket_no', t.ticket_no);
end $$;

create or replace function public.close_ticket(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not (public.is_admin() or public.has_perm('maintenance.edit')) then raise exception 'NOT_ALLOWED'; end if;
  update public.maintenance_tickets set status = 'closed' where id = p_id and status = 'done';
  if not found then raise exception 'NOT_PENDING'; end if;
  perform public._ticket_event(p_id, 'closed', null);
end $$;

-- ---------------------------------------------------------------------------
-- Grants, Realtime, photo bucket
-- ---------------------------------------------------------------------------
revoke execute on function public._digits(text), public._maintenance_recipients(), public._sla_late(text, numeric),
  public._match_apartment(uuid, text), public._ticket_event(uuid, text, text), public._portal_check_limit(uuid, text, text, text, int),
  public.portal_submit_ticket(uuid, text, text, uuid, text, text, text, text, text, text),
  public.portal_submit_feedback(uuid, text, text, uuid, text, text, boolean, jsonb, text, text, text),
  public.portal_submit_ticket_feedback(text, boolean, jsonb, text, text, text),
  public.portal_track(uuid, text, text, text, text),
  public.can_see_ticket(uuid), public.create_internal_ticket(uuid, uuid, text, text, text, text, boolean),
  public.staff_list(boolean), public.assign_ticket(uuid, uuid, text, timestamptz), public.link_ticket_apartment(uuid, uuid),
  public.link_feedback_apartment(uuid, uuid), public.mark_feedback_read(uuid[]), public.start_ticket(uuid),
  public.add_ticket_photo(uuid, text, text), public.complete_ticket(uuid, text, jsonb), public.close_ticket(uuid)
  from public, anon, authenticated;
grant execute on function public.can_see_ticket(uuid), public.create_internal_ticket(uuid, uuid, text, text, text, text, boolean),
  public.staff_list(boolean), public.assign_ticket(uuid, uuid, text, timestamptz), public.link_ticket_apartment(uuid, uuid),
  public.link_feedback_apartment(uuid, uuid), public.mark_feedback_read(uuid[]), public.start_ticket(uuid),
  public.add_ticket_photo(uuid, text, text), public.complete_ticket(uuid, text, jsonb), public.close_ticket(uuid) to authenticated;
grant execute on all functions in schema public to service_role;

do $$
declare t text;
begin
  foreach t in array array['maintenance_tickets', 'customer_feedback'] loop
    if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
       and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

insert into storage.buckets (id, name, public) values ('ticket-photos', 'ticket-photos', false) on conflict (id) do nothing;
update public.app_meta set value = '11', updated_at = now() where key = 'schema_phase';
