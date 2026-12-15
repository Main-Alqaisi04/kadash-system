-- V3 R1-G: shortages get their own notification category (red, "نقص"), not "فاقد".
create or replace function public._notif_category(k text) returns text language sql immutable as $$
  select case
    when k like 'feedback%'                       then 'feedback'
    when k like 'request%'                        then 'request'
    when k like 'close_approval%'                 then 'approval'
    when k = 'incident_shortage'                  then 'shortage'
    when k in ('incident_damaged', 'incident_rejected') then 'damage'
    when k = 'incident_lost'                      then 'lost'
    when k like 'incident%'                       then 'damage'
    when k like 'evaluation%'                     then 'evaluation'
    when k like 'message%'                        then 'message'
    when k like 'transfer%'                       then 'transfer'
    else 'general' end
$$;
update public.notifications set category = 'shortage' where kind = 'incident_shortage' and category <> 'shortage';
