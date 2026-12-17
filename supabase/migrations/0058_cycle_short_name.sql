-- R1 fixes (item 83): a short name/number per evaluation cycle, set by the admin when sending the form, for the tracking selector.
alter table public.evaluation_cycles add column if not exists short_name text check (short_name is null or char_length(short_name) <= 12);
