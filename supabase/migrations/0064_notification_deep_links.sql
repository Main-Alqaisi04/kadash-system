-- R1 fixes (items 53, 64): a «تسليم بانتظارك» / «طلبك جاهز للاستلام» notification opens the exact receipt page
-- (/transfers/<id>) where «استلمت الكل» is one tap, instead of the generic tasks list.
-- (The 24-hour reminder already runs: sla_check() every 15 minutes warns at the SLA «warn» hours, default 24.)
create or replace function public._notification_deep_link() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_ref uuid;
begin
  if new.kind = 'transfer_pending' and new.link = '/tasks' then
    select t.ref_id into v_ref from public.tasks t
     where t.assignee_id = new.user_id and t.type = 'receive' and t.ref_table = 'transfers' and t.status = 'open'
     order by t.created_at desc limit 1;
    if v_ref is not null then new.link := '/transfers/' || v_ref; end if;
  end if;
  return new;
end $$;
drop trigger if exists notifications_deep_link on public.notifications;
create trigger notifications_deep_link before insert on public.notifications for each row execute function public._notification_deep_link();
