-- 0023_warehouse_board (V2 A1b): the keeper's dashboard screen "لوحة المستودع" (/warehouse), on for the warehouse roles.
insert into public.role_screens (role_id, screen_key, visible, placement)
select r.id, 'warehouse.board', true, 'main'
  from public.roles r
 where r.key in ('warehouse_keeper', 'tools_keeper', 'mgr_warehouse')
on conflict (role_id, screen_key) do nothing;
