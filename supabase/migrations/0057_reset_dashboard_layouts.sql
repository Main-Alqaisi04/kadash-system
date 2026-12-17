-- R1 fixes (items 11, 69, 79): the dashboard was rebuilt (new blocks and tiles). Saved layouts of the old blocks are
-- cleared once so everybody starts from the new default; each user can customise again (تخصيص اللوحة).
update public.user_prefs set dashboard = '{}'::jsonb where dashboard <> '{}'::jsonb;
update public.settings set value = '{}'::jsonb where key = 'dashboard_defaults' and value <> '{}'::jsonb;
