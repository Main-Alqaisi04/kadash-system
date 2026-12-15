-- V3 Round 1 (R1-A.1, R1-J, R1-K): approvals off by default, timezone Asia/Amman, branding setting + public bucket.

-- Approval is an optional setting per operation type and starts OFF everywhere (owner decision, BUILD_PLAN 122).
update public.settings
   set value = jsonb_set(
         jsonb_set(
           jsonb_set(
             jsonb_set(
               jsonb_set(
                 jsonb_set(value, '{ops,transfer,required}', 'false'),
                 '{ops,return,required}', 'false'),
               '{ops,incident,required}', 'false'),
             '{ops,maintenance,required}', 'false'),
           '{ops,correction,required}', 'false'),
         '{ops,material_request,required}', 'false')
 where key = 'approvals';

update public.settings set value = value || '{"tz": "Asia/Amman"}'::jsonb
 where key = 'notifications' and coalesce(value ->> 'tz', 'Asia/Riyadh') = 'Asia/Riyadh';

-- Company logo and system name (admin only, through the settings screen)
insert into public.settings (key, value) values ('branding', '{"name": "", "logo_path": ""}'::jsonb)
on conflict (key) do nothing;

-- Public bucket: the logo is shown on the login page and the customer portal. Written by the server only.
insert into storage.buckets (id, name, public) values ('branding', 'branding', true) on conflict (id) do nothing;
