-- Fix: translate() maps characters by position. Digits first, then the tatweel (removed: no counterpart).
create or replace function public.normalize_name(p text) returns text
language sql immutable as $$
  select lower(regexp_replace(trim(translate(coalesce(p, ''), '٠١٢٣٤٥٦٧٨٩ـ', '0123456789')), '\s+', ' ', 'g'))
$$;

-- Recompute any stored keys (no-op on an empty table).
update public.items set normalized_name = public.normalize_name(name)
 where normalized_name is distinct from public.normalize_name(name);
