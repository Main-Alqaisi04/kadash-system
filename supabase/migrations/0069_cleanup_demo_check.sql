-- «تجربة الحذف»: runs the demo wipe inside a sub-transaction and ALWAYS rolls it back, so the admin can see that the real wipe
-- would succeed (no blocking links) without removing anything.
create or replace function public.cleanup_demo_check() returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'FORBIDDEN'; end if;
  begin
    perform public.cleanup_demo();
    raise exception 'DRYRUN_OK';
  exception when others then
    if sqlerrm = 'DRYRUN_OK' then return jsonb_build_object('ok', true); end if;
    return jsonb_build_object('ok', false, 'error', sqlerrm);
  end;
end $$;
revoke execute on function public.cleanup_demo_check() from public, anon;
grant execute on function public.cleanup_demo_check() to authenticated, service_role;
