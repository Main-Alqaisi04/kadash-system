-- Round 2 (items 19-22): optional location link, "أخرى" project, choice of forms per link / QR, and the new design-request form.

-- ---- 19, 20: location link and a project outside the company's list ---------------------------------------------------
alter table public.maintenance_tickets
  add column location_url text check (location_url is null or location_url ~* '^https?://'),
  add column outside_project boolean not null default false,
  add column project_other text;
alter table public.customer_feedback
  add column location_url text check (location_url is null or location_url ~* '^https?://'),
  add column outside_project boolean not null default false,
  add column project_other text;

-- ---- 22: which forms a link / QR offers --------------------------------------------------------------------------------
alter table public.portal_links
  add column forms text[] not null default array['rating', 'maintenance'] check (forms <@ array['rating', 'maintenance', 'design'] and cardinality(forms) > 0);
alter table public.apartment_tokens
  add column forms text[] not null default array['rating', 'maintenance'] check (forms <@ array['rating', 'maintenance', 'design'] and cardinality(forms) > 0);
alter table public.projects
  add column portal_forms text[] check (portal_forms is null or (portal_forms <@ array['rating', 'maintenance', 'design'] and cardinality(portal_forms) > 0));

-- new apartment tokens of a project start with the project's choice
create or replace function public.project_qr(p_project uuid, p_rotate uuid default null)
returns table (apartment_id uuid, number text, floor_number int, building text, token text)
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'FORBIDDEN'; end if;
  insert into public.apartment_tokens (apartment_id, forms)
    select a.id, coalesce((select p.portal_forms from public.projects p where p.id = p_project), array['rating', 'maintenance'])
      from public.apartments a join public.floors f on f.id = a.floor_id join public.buildings b on b.id = f.building_id
     where b.project_id = p_project on conflict do nothing;
  if p_rotate is not null then
    update public.apartment_tokens set token = replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''), rotated_at = now() where apartment_tokens.apartment_id = p_rotate;
  end if;
  return query select a.id, a.number, f.number, b.name, t.token
    from public.apartments a join public.floors f on f.id = a.floor_id join public.buildings b on b.id = f.building_id join public.apartment_tokens t on t.apartment_id = a.id
   where b.project_id = p_project order by b.name, f.number, a.number;
end $$;

-- the admin sets the forms of a whole project (p_apartment null) or of one apartment
create or replace function public.set_qr_forms(p_project uuid, p_apartment uuid, p_forms text[]) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'FORBIDDEN'; end if;
  perform 1 from public.project_qr(p_project);  -- makes sure every apartment has a token
  if p_apartment is null then
    update public.projects set portal_forms = p_forms where id = p_project;
    update public.apartment_tokens t set forms = p_forms
      from public.apartments a join public.floors f on f.id = a.floor_id join public.buildings b on b.id = f.building_id
     where t.apartment_id = a.id and b.project_id = p_project;
  else
    update public.apartment_tokens set forms = p_forms where apartment_id = p_apartment;
  end if;
end $$;
revoke execute on function public.set_qr_forms(uuid, uuid, text[]) from public, anon;
grant execute on function public.set_qr_forms(uuid, uuid, text[]) to authenticated;

-- ---- design requests -----------------------------------------------------------------------------------------------------
alter table public.portal_submissions drop constraint portal_submissions_kind_check;
alter table public.portal_submissions add constraint portal_submissions_kind_check
  check (kind in ('apartment_rating', 'maintenance_request', 'maintenance_rating', 'track', 'design_request'));

create table public.design_requests (
  id               uuid primary key default gen_random_uuid(),
  request_no       text not null unique,
  name             text not null,
  phone            text not null,
  project_id       uuid references public.projects(id) on delete set null,
  outside_project  boolean not null default false,
  project_other    text,
  apartment_no_text text,
  area_m2          numeric(9, 2) check (area_m2 is null or area_m2 > 0),
  location_url     text check (location_url is null or location_url ~* '^https?://'),
  description      text not null,
  status           text not null default 'new' check (status in ('new', 'in_progress', 'done')),
  notes            text,
  link_id          uuid references public.portal_links(id) on delete set null,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create index design_requests_status_idx on public.design_requests (status, created_at desc);
create table public.design_request_photos (
  id         uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.design_requests(id) on delete cascade,
  path       text not null,
  created_at timestamptz not null default now()
);
alter table public.design_requests enable row level security;
alter table public.design_request_photos enable row level security;
create trigger design_requests_updated_at before update on public.design_requests for each row execute function public.set_updated_at();
create trigger design_requests_audit after insert or update or delete on public.design_requests for each row execute function public.audit_row();
create trigger design_request_photos_audit after insert or update or delete on public.design_request_photos for each row execute function public.audit_row();
create policy design_read on public.design_requests for select to authenticated using (public.is_admin() or public.has_perm('customers.view'));
create policy design_photos_read on public.design_request_photos for select to authenticated using (public.is_admin() or public.has_perm('customers.view'));
grant select on public.design_requests, public.design_request_photos to authenticated;
grant all on public.design_requests, public.design_request_photos to service_role;

-- the design manager sees them; the screen is given to the admin and the design manager
insert into public.role_permissions (role_id, permission_key)
select r.id, 'customers.view' from public.roles r where r.key = 'mgr_design' on conflict do nothing;
insert into public.role_screens (role_id, screen_key, visible, placement)
select r.id, 'customers.design', true, 'main' from public.roles r where r.key in ('admin', 'mgr_design') on conflict (role_id, screen_key) do nothing;

create or replace function public._design_recipients() returns setof uuid
language sql stable security definer set search_path = public as $$
  select distinct ur.user_id from public.user_roles ur join public.roles r on r.id = ur.role_id join public.users u on u.id = ur.user_id
   where u.is_active and (r.kind = 'admin' or r.key = 'mgr_design')
$$;

create or replace function public.design_set_status(p_id uuid, p_status text, p_notes text default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not (public.is_admin() or public.has_perm('customers.view')) then raise exception 'NOT_ALLOWED'; end if;
  if p_status not in ('new', 'in_progress', 'done') then raise exception 'FIELDS_REQUIRED'; end if;
  update public.design_requests set status = p_status, notes = coalesce(nullif(btrim(p_notes), ''), notes) where id = p_id;
end $$;
revoke execute on function public.design_set_status(uuid, text, text) from public, anon;
grant execute on function public.design_set_status(uuid, text, text) to authenticated;

-- ---- the public submit functions (service role only) ----------------------------------------------------------------------
drop function public.portal_submit_ticket(uuid, text, text, uuid, text, text, text, text, text, text);
create or replace function public.portal_submit_ticket(
  p_link uuid, p_name text, p_phone text, p_project uuid, p_apt_no text, p_address text,
  p_problem text, p_desc text, p_ip text, p_device text, p_location text default null, p_other text default null
) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_set jsonb := coalesce((select value from public.settings where key = 'maintenance'), '{}'::jsonb);
  v_apt uuid; v_id uuid; v_no text; r uuid; v_late numeric := public._sla_late('maintenance', 48);
  v_out boolean := p_project is null;
begin
  if not exists (select 1 from public.portal_links where id = p_link and active) then raise exception 'LINK_INVALID'; end if;
  if length(public._digits(p_phone)) < 7 then raise exception 'PHONE_REQUIRED'; end if;
  if coalesce(btrim(p_name), '') = '' or coalesce(btrim(p_desc), '') = '' or coalesce(btrim(p_problem), '') = '' then raise exception 'FIELDS_REQUIRED'; end if;
  if v_out then
    if coalesce(btrim(p_other), '') = '' then raise exception 'FIELDS_REQUIRED'; end if;
  elsif not exists (select 1 from public.projects where id = p_project and status = 'active') then raise exception 'FIELDS_REQUIRED'; end if;
  perform public._portal_check_limit(p_link, 'maintenance_request', p_ip, p_device, coalesce((v_set ->> 'portal_daily_limit')::int, 5));
  v_apt := case when v_out then null else public._match_apartment(p_project, p_apt_no) end;
  v_no := public.next_doc_no('TKT');
  insert into public.maintenance_tickets (ticket_no, source, requester_name, requester_phone, project_id, apartment_no_text, address_text,
         apartment_id, match_status, problem_type, description, due_at, link_id, location_url, outside_project, project_other)
  values (v_no, 'portal', btrim(p_name), btrim(p_phone), p_project, nullif(btrim(p_apt_no), ''), nullif(btrim(p_address), ''),
          v_apt, case when v_apt is null then 'unmatched' else 'matched' end, btrim(p_problem), btrim(p_desc),
          now() + make_interval(secs => (v_late * 3600)::int), p_link, nullif(btrim(p_location), ''), v_out, case when v_out then btrim(p_other) end)
  returning id into v_id;
  insert into public.ticket_events (ticket_id, event, note) values (v_id, 'created', 'طلب من بوابة الزبون');
  foreach r in array coalesce((select array_agg(x) from public._maintenance_recipients() x), '{}'::uuid[]) loop
    perform public._notify(r, 'info', 'ticket_new', 'طلب صيانة جديد ' || v_no, btrim(p_problem) || ' · ' || btrim(p_name)
           || case when v_out then ' · خارج المشاريع' when v_apt is null then ' · شقة غير مطابقة' else '' end, '/maintenance/' || v_id);
  end loop;
  return jsonb_build_object('id', v_id, 'ticket_no', v_no, 'matched', v_apt is not null);
end $$;

drop function public.portal_submit_feedback(uuid, text, text, uuid, text, text, boolean, jsonb, text, text, text);
create or replace function public.portal_submit_feedback(
  p_link uuid, p_name text, p_phone text, p_project uuid, p_apt_no text, p_address text,
  p_satisfied boolean, p_answers jsonb, p_notes text, p_ip text, p_device text, p_location text default null, p_other text default null
) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_set jsonb := coalesce((select value from public.settings where key = 'maintenance'), '{}'::jsonb);
  v_apt uuid; v_id uuid; r uuid; v_out boolean := p_project is null;
begin
  if not exists (select 1 from public.portal_links where id = p_link and active) then raise exception 'LINK_INVALID'; end if;
  if length(public._digits(p_phone)) < 7 then raise exception 'PHONE_REQUIRED'; end if;
  if coalesce(btrim(p_name), '') = '' or p_satisfied is null then raise exception 'FIELDS_REQUIRED'; end if;
  if v_out then
    if coalesce(btrim(p_other), '') = '' then raise exception 'FIELDS_REQUIRED'; end if;
  elsif not exists (select 1 from public.projects where id = p_project and status = 'active') then raise exception 'FIELDS_REQUIRED'; end if;
  perform public._portal_check_limit(p_link, 'apartment_rating', p_ip, p_device, coalesce((v_set ->> 'portal_daily_limit')::int, 5));
  v_apt := case when v_out then null else public._match_apartment(p_project, p_apt_no) end;
  insert into public.customer_feedback (kind, name, phone, project_id, apartment_no_text, address_text, apartment_id, match_status,
         satisfied, answers, notes, link_id, location_url, outside_project, project_other)
  values ('apartment', btrim(p_name), btrim(p_phone), p_project, nullif(btrim(p_apt_no), ''), nullif(btrim(p_address), ''), v_apt,
          case when v_apt is null then 'unmatched' else 'matched' end, p_satisfied, coalesce(p_answers, '[]'::jsonb), nullif(btrim(p_notes), ''), p_link,
          nullif(btrim(p_location), ''), v_out, case when v_out then btrim(p_other) end)
  returning id into v_id;
  if not p_satisfied then
    foreach r in array coalesce((select array_agg(x) from public._maintenance_recipients() x), '{}'::uuid[]) loop
      perform public._notify(r, 'urgent', 'feedback_unhappy', 'تقييم شقة: غير راضٍ', btrim(p_name) || case when v_out then ' · خارج المشاريع' when v_apt is null then ' · شقة غير مطابقة' else '' end, '/customers/ratings');
    end loop;
  end if;
  return jsonb_build_object('id', v_id);
end $$;

create or replace function public.portal_submit_design(
  p_link uuid, p_name text, p_phone text, p_project uuid, p_other text, p_apt_no text, p_area numeric, p_location text, p_desc text, p_ip text, p_device text
) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_set jsonb := coalesce((select value from public.settings where key = 'maintenance'), '{}'::jsonb);
  v_id uuid; v_no text; r uuid; v_out boolean := p_project is null;
begin
  if not exists (select 1 from public.portal_links where id = p_link and active) then raise exception 'LINK_INVALID'; end if;
  if length(public._digits(p_phone)) < 7 then raise exception 'PHONE_REQUIRED'; end if;
  if coalesce(btrim(p_name), '') = '' or coalesce(btrim(p_desc), '') = '' then raise exception 'FIELDS_REQUIRED'; end if;
  if v_out then
    if coalesce(btrim(p_other), '') = '' then raise exception 'FIELDS_REQUIRED'; end if;
  elsif not exists (select 1 from public.projects where id = p_project and status = 'active') then raise exception 'FIELDS_REQUIRED'; end if;
  perform public._portal_check_limit(p_link, 'design_request', p_ip, p_device, coalesce((v_set ->> 'portal_daily_limit')::int, 5));
  v_no := public.next_doc_no('DSN');
  insert into public.design_requests (request_no, name, phone, project_id, outside_project, project_other, apartment_no_text, area_m2, location_url, description, link_id)
  values (v_no, btrim(p_name), btrim(p_phone), p_project, v_out, case when v_out then btrim(p_other) end, nullif(btrim(p_apt_no), ''),
          case when p_area > 0 then p_area end, nullif(btrim(p_location), ''), btrim(p_desc), p_link)
  returning id into v_id;
  foreach r in array coalesce((select array_agg(x) from public._design_recipients() x), '{}'::uuid[]) loop
    perform public._notify(r, 'info', 'design_new', 'طلب تصميم جديد ' || v_no, btrim(p_name) || case when v_out then ' · خارج المشاريع' else '' end, '/customers/design');
  end loop;
  return jsonb_build_object('id', v_id, 'request_no', v_no);
end $$;

revoke execute on function public.portal_submit_ticket(uuid, text, text, uuid, text, text, text, text, text, text, text, text),
  public.portal_submit_feedback(uuid, text, text, uuid, text, text, boolean, jsonb, text, text, text, text, text),
  public.portal_submit_design(uuid, text, text, uuid, text, text, numeric, text, text, text, text),
  public._design_recipients() from public, anon, authenticated;

-- dashboard counter
create or replace function public.dash_counts_r2() returns jsonb
language sql stable security invoker set search_path = public as $$
  select jsonb_build_object(
    'pending_regs', (select count(*) from public.users where status = 'pending'),
    'design_new', (select count(*) from public.design_requests where status = 'new')
  )
$$;
grant execute on all functions in schema public to service_role;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'design_requests') then
    alter publication supabase_realtime add table public.design_requests;
  end if;
end $$;
