-- DESIGN.md: Western digits 0-9 everywhere. Item names from files often use Arabic-Indic digits;
-- store them with Western digits (matching already ignores the difference: normalize_name).
create or replace function public.items_normalize() returns trigger
language plpgsql as $$
begin
  new.name := regexp_replace(trim(translate(new.name, '٠١٢٣٤٥٦٧٨٩', '0123456789')), '\s+', ' ', 'g');
  new.normalized_name := public.normalize_name(new.name);
  return new;
end $$;

update public.items set name = name where name ~ '[٠-٩]';
