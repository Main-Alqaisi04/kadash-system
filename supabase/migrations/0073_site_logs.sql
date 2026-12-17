-- R1 fixes (item 65): the guard logs what enters / leaves the site in one tap (optional photo + note).
-- Written only through log_site() (it also tells the project's managers); read by admin, the author and the project's members.
create table public.site_logs (
  id          uuid primary key default gen_random_uuid(),
  project_id  uuid not null references public.projects(id) on delete restrict,
  direction   text not null check (direction in ('in', 'out')),
  subject     text not null check (char_length(btrim(subject)) between 1 and 200),
  note        text,
  photo_path  text,
  created_at  timestamptz not null default now(),
  created_by  uuid not null default auth.uid() references public.users(id)
);
create index site_logs_project_created on public.site_logs (project_id, created_at desc);
alter table public.site_logs enable row level security;
create policy site_logs_read on public.site_logs for select to authenticated
  using (public.is_admin() or created_by = auth.uid() or project_id in (select public.my_project_ids()));
create trigger site_logs_audit after insert or update or delete on public.site_logs for each row execute function public.audit_row();

create or replace function public.log_site(p_project uuid, p_direction text, p_subject text, p_note text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid; r uuid; v_name text;
begin
  if auth.uid() is null then raise exception 'NOT_ALLOWED'; end if;
  if not (public.is_admin() or p_project in (select public.my_project_ids())) then raise exception 'NOT_ALLOWED'; end if;
  if p_direction not in ('in', 'out') then raise exception 'BAD_DIRECTION'; end if;
  if coalesce(btrim(p_subject), '') = '' then raise exception 'NOTE_REQUIRED'; end if;
  insert into public.site_logs (project_id, direction, subject, note) values (p_project, p_direction, btrim(p_subject), nullif(btrim(coalesce(p_note, '')), '')) returning id into v_id;
  select name into v_name from public.projects where id = p_project;
  -- the project's managers hear about every exit (anti-loss); entries are only logged
  if p_direction = 'out' then
    foreach r in array coalesce((select array_agg(distinct up.user_id) from public.user_projects up join public.users u on u.id = up.user_id join public.roles ro on ro.id = u.role_id
                                  where up.project_id = p_project and u.is_active and ro.kind = 'manager'), '{}'::uuid[]) loop
      perform public._notify(r, 'info', 'site_out', 'خروج من ' || v_name, btrim(p_subject), '/guard');
    end loop;
  end if;
  return v_id;
end $$;
revoke execute on function public.log_site(uuid, text, text, text) from public, anon;
grant execute on function public.log_site(uuid, text, text, text) to authenticated, service_role;
