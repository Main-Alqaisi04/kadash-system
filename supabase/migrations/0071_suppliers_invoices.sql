-- R1 fixes (item 72): invoice photos (one or more) on a goods receipt from a supplier.
alter table public.transfers add column if not exists invoice_paths text[] not null default '{}';
