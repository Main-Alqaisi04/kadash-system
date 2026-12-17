-- Many people share one office / site network (one public IP). Limits must not be per IP only.
-- Login lock: already per USERNAME only (register_failed_login), nothing counts by IP.

-- Self-registration: a whole office may register on the same day. Per IP 30/hour (flood guard), 300/hour overall.
create or replace function public.signup_allowed(p_key text) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  delete from public.signup_attempts where created_at < now() - interval '2 days';
  if (select count(*) from public.signup_attempts where key = p_key and created_at > now() - interval '1 hour') >= 30 then return false; end if;
  if (select count(*) from public.signup_attempts where created_at > now() - interval '1 hour') >= 300 then return false; end if;
  insert into public.signup_attempts (key) values (p_key);
  return true;
end $$;

-- Customer portal daily limit: per DEVICE (the limit in settings, default 5); the shared IP only trips at 10x that,
-- so customers on one site network or one mobile carrier address do not block each other.
create or replace function public._portal_check_limit(p_link uuid, p_kind text, p_ip text, p_device text, p_limit int)
returns void language plpgsql security definer set search_path = public as $$
declare v_dev int; v_ip int;
begin
  select count(*) filter (where p_device is not null and s.device_hash = p_device),
         count(*) filter (where p_ip is not null and s.ip_hash = p_ip)
    into v_dev, v_ip
    from public.portal_submissions s where s.created_at > now() - interval '24 hours' and s.kind = p_kind;
  if v_dev >= p_limit or v_ip >= p_limit * 10 then raise exception 'DAILY_LIMIT'; end if;
  insert into public.portal_submissions (link_id, kind, ip_hash, device_hash) values (p_link, p_kind, p_ip, p_device);
end $$;
