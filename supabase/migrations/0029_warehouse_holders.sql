-- V3 R1-C: every warehouse has its custody holder from the moment it exists (an empty new warehouse can then be
-- opened in the delivery / receive screens), plus remembered last choices.
create or replace function public._warehouse_holder_trg() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform public.holder_for('warehouse', new.id, null);
  return new;
end $$;
create trigger warehouses_holder after insert on public.warehouses for each row execute function public._warehouse_holder_trg();
revoke execute on function public._warehouse_holder_trg() from public, anon, authenticated;

select public.holder_for('warehouse', w.id, null) from public.warehouses w;
