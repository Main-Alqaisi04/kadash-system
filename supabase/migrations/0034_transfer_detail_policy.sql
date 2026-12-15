-- Security review of 0032: transfer_detail must show exactly what the transfers_read policy shows
-- (holders I may see, or a PENDING transfer where I am the receiver / creator) and no storage paths.
do $$
declare d text; n text;
begin
  select pg_get_functiondef('public.transfer_detail(uuid)'::regprocedure) into d;
  n := replace(d, 'if not (public.is_admin() or t.created_by = me or t.receiver_user_id = me
          or (t.from_holder is not null and public.can_see_holder(t.from_holder))
          or (t.to_holder is not null and public.can_see_holder(t.to_holder))
          or exists (select 1 from public.tasks k where k.ref_table = ''transfers'' and k.ref_id = p_id and k.assignee_id = me)) then',
'if not (public.is_admin()
          or (t.from_holder is not null and public.can_see_holder(t.from_holder))
          or (t.to_holder is not null and public.can_see_holder(t.to_holder))
          or (t.status = ''pending'' and (t.receiver_user_id = me or t.created_by = me))) then');
  if n = d then raise exception 'transfer_detail: visibility block not found'; end if;
  d := n;
  n := replace(d, '''condition_received'', l.condition_received,
                ''photo'', l.photo_path)', '''condition_received'', l.condition_received)');
  if n = d then raise exception 'transfer_detail: photo field not found'; end if;
  execute n;
end $$;
