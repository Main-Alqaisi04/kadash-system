-- 0039 added scope 'project' but the row check still demanded an apartment or a floor.
alter table public.material_requests drop constraint if exists material_requests_check;
alter table public.material_requests add constraint material_requests_check check (
     (scope = 'apartment' and apartment_id is not null and floor_id is null)
  or (scope = 'floor' and floor_id is not null and apartment_id is null)
  or (scope = 'project' and apartment_id is null and floor_id is null));
