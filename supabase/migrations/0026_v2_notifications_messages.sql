-- V2 batch C: notification categories + Realtime, admin messages with read receipts.

-- Categories -----------------------------------------------------------------------------------
alter table public.notifications add column category text not null default 'general';
create or replace function public._notif_category(k text) returns text language sql immutable as $$
  select case
    when k like 'feedback%'                       then 'feedback'
    when k like 'request%'                        then 'request'
    when k like 'close_approval%'                 then 'approval'
    when k in ('incident_damaged', 'incident_rejected') then 'damage'
    when k in ('incident_lost', 'incident_shortage')    then 'lost'
    when k like 'incident%'                       then 'damage'
    when k like 'evaluation%'                     then 'evaluation'
    when k like 'message%'                        then 'message'
    when k like 'transfer%'                       then 'transfer'
    else 'general' end
$$;
update public.notifications set category = public._notif_category(kind);
create index notifications_cat_idx on public.notifications (user_id, category, created_at desc);

create or replace function public.notifications_set_category() returns trigger language plpgsql as $$
begin
  if new.category = 'general' then new.category := public._notif_category(new.kind); end if;
  return new;
end $$;
create trigger notifications_set_category before insert on public.notifications
  for each row execute function public.notifications_set_category();

-- Live bell + sound: the table joins the Realtime publication (RLS filters rows per user)
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'notifications') then
    alter publication supabase_realtime add table public.notifications;
  end if;
end $$;

-- Admin messages -------------------------------------------------------------------------------
create table public.admin_messages (
  id         uuid primary key default gen_random_uuid(),
  sender_id  uuid not null references public.users(id) on delete cascade,
  title      text not null check (length(btrim(title)) > 0),
  body       text not null check (length(btrim(body)) > 0),
  priority   text not null default 'normal' check (priority in ('normal', 'important', 'urgent')),
  audience   text not null,
  created_at timestamptz not null default now()
);
create table public.message_recipients (
  message_id uuid not null references public.admin_messages(id) on delete cascade,
  user_id    uuid not null references public.users(id) on delete cascade,
  read_at    timestamptz,
  primary key (message_id, user_id)
);
create index message_recipients_user_idx on public.message_recipients (user_id, read_at);
alter table public.admin_messages enable row level security;
alter table public.message_recipients enable row level security;
create policy admin_messages_read on public.admin_messages for select to authenticated
  using (public.is_admin() or exists (select 1 from public.message_recipients r where r.message_id = id and r.user_id = auth.uid()));
create policy message_recipients_read on public.message_recipients for select to authenticated
  using (public.is_admin() or user_id = auth.uid());
grant select on public.admin_messages, public.message_recipients to authenticated;
grant all on public.admin_messages, public.message_recipients to service_role;
create trigger admin_messages_audit after insert or delete on public.admin_messages for each row execute function public.audit_row();

-- send: one user, several, a whole role, or everyone. urgent = notification with sound + push.
create or replace function public.send_admin_message(p_title text, p_body text, p_priority text, p_users uuid[], p_roles text[], p_all boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_id uuid; r uuid; v_n int := 0; v_aud text;
begin
  if not public.is_admin() then raise exception 'FORBIDDEN'; end if;
  if coalesce(btrim(p_title), '') = '' or coalesce(btrim(p_body), '') = '' then raise exception 'EMPTY_MESSAGE'; end if;
  if p_priority not in ('normal', 'important', 'urgent') then raise exception 'BAD_PRIORITY'; end if;
  v_aud := case when p_all then 'الجميع' when coalesce(array_length(p_roles, 1), 0) > 0 then 'أدوار: ' || array_to_string(p_roles, '، ')
                else 'أفراد' end;
  insert into public.admin_messages (sender_id, title, body, priority, audience)
  values (auth.uid(), btrim(p_title), btrim(p_body), p_priority, v_aud) returning id into v_id;
  for r in
    select distinct u.id from public.users u join public.roles ro on ro.id = u.role_id
     where u.is_active and u.id <> auth.uid()
       and (coalesce(p_all, false) or u.id = any (coalesce(p_users, '{}')) or ro.key = any (coalesce(p_roles, '{}')))
  loop
    insert into public.message_recipients (message_id, user_id) values (v_id, r);
    perform public._notify(r, case when p_priority = 'urgent' then 'urgent' else 'info' end, 'message',
      case p_priority when 'urgent' then 'رسالة عاجلة: ' when 'important' then 'رسالة مهمة: ' else 'رسالة: ' end || btrim(p_title),
      left(btrim(p_body), 200), '/home');
    v_n := v_n + 1;
  end loop;
  if v_n = 0 then raise exception 'NO_RECIPIENTS'; end if;
  return jsonb_build_object('id', v_id, 'count', v_n);
end $$;

create or replace function public.mark_message_read(p_id uuid) returns void
language sql security definer set search_path = public as $$
  update public.message_recipients set read_at = coalesce(read_at, now()) where message_id = p_id and user_id = auth.uid();
$$;

revoke execute on function public.send_admin_message(text, text, text, uuid[], text[], boolean), public.mark_message_read(uuid) from public, anon;
grant execute on function public.send_admin_message(text, text, text, uuid[], text[], boolean), public.mark_message_read(uuid) to authenticated;

-- screen for the admin's composer (the admin sees every screen; nothing to seed for roles)
