-- R1 fixes: the last people I delivered to (quick buttons at the top of the person picker, FIXES_R1 item 56).
create or replace function public.recent_recipients(p_limit int default 3) returns jsonb
language sql stable security invoker set search_path = public as $$
  select coalesce(jsonb_agg(u order by last desc), '[]'::jsonb) from (
    select t.receiver_user_id as u, max(t.created_at) as last
      from public.transfers t
     where t.created_by = auth.uid() and t.type in ('issue', 'handover') and t.receiver_user_id is not null
       and t.status in ('pending', 'confirmed', 'partial')
     group by t.receiver_user_id
     order by max(t.created_at) desc
     limit greatest(p_limit, 1)
  ) x
$$;
revoke execute on function public.recent_recipients(int) from public, anon;
grant execute on function public.recent_recipients(int) to authenticated, service_role;
