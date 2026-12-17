-- R1 fixes (67): one permanent portal token per apartment (printed once as a QR). Admin-only; the public pages read it with the service role.
create table public.apartment_tokens (
  apartment_id uuid primary key references public.apartments(id) on delete cascade,
  token        text not null unique default replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''),
  created_at   timestamptz not null default now(),
  rotated_at   timestamptz
);
alter table public.apartment_tokens enable row level security;
create policy apartment_tokens_admin on public.apartment_tokens for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- All apartments of a project with their token (created on first call). p_rotate: replace the token of one apartment (a lost / leaked sticker).
create or replace function public.project_qr(p_project uuid, p_rotate uuid default null)
returns table (apartment_id uuid, number text, floor_number int, building text, token text)
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'FORBIDDEN'; end if;
  insert into public.apartment_tokens (apartment_id)
    select a.id from public.apartments a join public.floors f on f.id = a.floor_id join public.buildings b on b.id = f.building_id
     where b.project_id = p_project on conflict do nothing;
  if p_rotate is not null then
    update public.apartment_tokens set token = replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''), rotated_at = now() where apartment_tokens.apartment_id = p_rotate;
  end if;
  return query select a.id, a.number, f.number, b.name, t.token
    from public.apartments a join public.floors f on f.id = a.floor_id join public.buildings b on b.id = f.building_id join public.apartment_tokens t on t.apartment_id = a.id
   where b.project_id = p_project order by b.name, f.number, a.number;
end $$;
revoke execute on function public.project_qr(uuid, uuid) from public, anon;
grant execute on function public.project_qr(uuid, uuid) to authenticated, service_role;
