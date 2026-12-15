-- V3 R1-L: indexes for the "first 50 rows" lists, the dashboard's four numbers and the unread bell.
create index if not exists transfers_status_created_idx on public.transfers (status, created_at desc);
create index if not exists transfers_creator_created_idx on public.transfers (created_by, created_at desc);
create index if not exists transfers_receiver_status_idx on public.transfers (receiver_user_id, status) where status = 'pending';
create index if not exists incidents_kind_status_idx on public.incidents (kind, status, created_at desc);
create index if not exists notifications_user_unread_idx on public.notifications (user_id, created_at desc) where read_at is null;
