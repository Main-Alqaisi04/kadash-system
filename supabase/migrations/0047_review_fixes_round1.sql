-- Code review of Round 1.
-- 1) The admin can answer any pending transfer (respond_transfer allows it), so the receipt screen must show the buttons.
-- 2) close_shortage: the blamed person must be an active user, and the blamed person is the one who is told.
-- 3) remember_choice: merge one key on the server (two quick picks no longer overwrite each other).
do $$
declare d text; n text;
begin
  select pg_get_functiondef('public.transfer_detail(uuid)'::regprocedure) into d;
  n := replace(d, 'v_resp := t.status = ''pending'' and (t.receiver_user_id = me', 'v_resp := t.status = ''pending'' and (public.is_admin() or t.receiver_user_id = me');
  if n = d then raise exception 'transfer_detail: anchor not found'; end if;
  execute n;

  select pg_get_functiondef('public.close_shortage(uuid, text, uuid, text)'::regprocedure) into d;
  n := replace(d, E'  if p_resolution not in (''found'', ''loss'') then raise exception ''INVALID_RESOLUTION''; end if;',
    E'  if p_resolution not in (''found'', ''loss'') then raise exception ''INVALID_RESOLUTION''; end if;\n  if p_user is not null and not exists (select 1 from public.users u where u.id = p_user and u.is_active) then raise exception ''NOT_FOUND''; end if;');
  if n = d then raise exception 'close_shortage: validation anchor not found'; end if;
  d := n;
  n := replace(d, 'perform public._notify(h.user_id, ''info'', ''incident_closed'', ''سُجّل فقدان مواد ناقصة عليك'', t.doc_no, ''/transfers/'' || t.id)
       from public.holders h where h.id = t.from_holder and h.user_id is not null and h.user_id = coalesce(p_user, h.user_id);',
    'perform public._notify(coalesce(p_user, h.user_id), ''info'', ''incident_closed'', ''سُجّل فقدان مواد ناقصة عليك'', t.doc_no, ''/transfers/'' || t.id)
       from public.holders h where h.id = t.from_holder and coalesce(p_user, h.user_id) is not null;');
  if n = d then raise exception 'close_shortage: notify anchor not found'; end if;
  execute n;
end $$;

create or replace function public.remember_choice(p_key text, p_value text) returns void
language sql security invoker set search_path = public as $$
  insert into public.user_prefs (user_id, last_choice, updated_at)
  select auth.uid(), jsonb_build_object(p_key, p_value), now() where auth.uid() is not null and p_key in ('project', 'warehouse', 'person')
  on conflict (user_id) do update set last_choice = coalesce(public.user_prefs.last_choice, '{}'::jsonb) || excluded.last_choice, updated_at = now()
$$;
revoke execute on function public.remember_choice(text, text) from public, anon;
grant execute on function public.remember_choice(text, text) to authenticated, service_role;
