-- 0003_reference_data: system roles, permission matrix, role defaults (screens + permissions), default settings.
-- Screen keys must match SCREENS in src/lib/nav.ts; permission keys match src/lib/permissions.ts.

-- Roles -----------------------------------------------------------------------
insert into public.roles (key, name_ar, kind, is_system, sort) values
  ('admin',            'أدمن',              'admin',    true, 10),
  ('mgr_maintenance',  'مدير صيانة',        'manager',  true, 20),
  ('mgr_projects',     'مدير مشاريع',       'manager',  true, 21),
  ('mgr_warehouse',    'مدير مستودعات',     'manager',  true, 22),
  ('mgr_design',       'مدير تصميم',        'manager',  true, 23),
  ('warehouse_keeper', 'أمين مستودع',       'employee', true, 30),
  ('tools_keeper',     'موظف عدة',          'employee', true, 31),
  ('driver',           'سائق',              'employee', true, 32),
  ('driver_secondary', 'سائق ثانوي',        'employee', true, 33),
  ('maintenance_tech', 'موظف صيانة',        'employee', true, 34),
  ('engineer',         'مهندس/مشرف',        'employee', true, 35),
  ('special',          'موظف بمهام خاصة',   'employee', true, 36)
on conflict (key) do nothing;

-- Permissions (section × action) ------------------------------------------------
insert into public.permissions (key, section, action, label_ar, sort)
select s.section || '.' || a.action, s.section, a.action,
       a.label || ' · ' || s.label, s.sort * 10 + a.sort
from (values
  ('tasks',       'المهام',           1, array['view','edit','delete']),
  ('warehouse',   'المستودع',         2, array['view','edit','approve','export','delete']),
  ('custody',     'العهدة',           3, array['view','edit','approve','export']),
  ('reports',     'البلاغات',         4, array['view','edit','approve','export','delete']),
  ('projects',    'المشاريع والمواد', 5, array['view','edit','approve','export','delete']),
  ('maintenance', 'الصيانة',          6, array['view','edit','approve','export','delete']),
  ('evaluations', 'التقييم',          7, array['view','edit','approve','export']),
  ('customers',   'الزبائن',          8, array['view','edit','export','delete']),
  ('admin',       'الإدارة',          9, array['view','export','delete'])
) as s(section, label, sort, actions)
join (values
  ('view', 'عرض', 1), ('edit', 'تعديل', 2), ('approve', 'اعتماد', 3), ('export', 'تصدير', 4), ('delete', 'حذف', 5)
) as a(action, label, sort) on a.action = any (s.actions)
on conflict (key) do nothing;

-- Role default screens ------------------------------------------------------------
with defaults(role_key, screens) as (values
  ('admin', array[
    'tasks.mine','tasks.notifications','tasks.team',
    'warehouse.receive','warehouse.issue','warehouse.returns','warehouse.stock',
    'custody.mine','custody.apartments','custody.move',
    'reports.new','reports.list',
    'projects.list','projects.apartments','projects.items','projects.tools','projects.requests','projects.rules',
    'maintenance.inbox','maintenance.assign','maintenance.jobs',
    'evaluations.mine','evaluations.team','evaluations.forms','evaluations.results',
    'customers.ratings','customers.maintenance_ratings','customers.requests','customers.portal',
    'admin.dashboard','admin.users','admin.roles','admin.settings','admin.audit','admin.history']),
  ('mgr_maintenance', array[
    'tasks.mine','tasks.notifications','tasks.team','custody.mine','reports.new','reports.list',
    'maintenance.inbox','maintenance.assign','maintenance.jobs','evaluations.mine','evaluations.team',
    'customers.requests','customers.maintenance_ratings','admin.dashboard']),
  ('mgr_projects', array[
    'tasks.mine','tasks.notifications','tasks.team','custody.mine','custody.apartments','reports.new','reports.list',
    'projects.list','projects.apartments','projects.items','projects.tools','projects.requests','projects.rules',
    'evaluations.mine','evaluations.team','admin.dashboard']),
  ('mgr_warehouse', array[
    'tasks.mine','tasks.notifications','tasks.team',
    'warehouse.receive','warehouse.issue','warehouse.returns','warehouse.stock',
    'custody.mine','custody.apartments','custody.move','reports.new','reports.list',
    'projects.items','projects.tools','evaluations.mine','evaluations.team','admin.dashboard']),
  ('mgr_design', array[
    'tasks.mine','tasks.notifications','tasks.team','custody.mine','custody.apartments','reports.new',
    'projects.list','projects.apartments','projects.requests','projects.rules',
    'evaluations.mine','evaluations.team','admin.dashboard']),
  ('warehouse_keeper', array[
    'tasks.mine','tasks.notifications','warehouse.receive','warehouse.issue','warehouse.returns','warehouse.stock',
    'custody.mine','reports.new','reports.list','evaluations.mine']),
  ('tools_keeper', array[
    'tasks.mine','tasks.notifications','warehouse.receive','warehouse.issue','warehouse.returns','warehouse.stock',
    'custody.mine','reports.new','reports.list','projects.tools','evaluations.mine']),
  ('driver', array['tasks.mine','tasks.notifications','custody.mine','reports.new','evaluations.mine']),
  ('driver_secondary', array['tasks.mine','tasks.notifications','custody.mine','reports.new','evaluations.mine']),
  ('maintenance_tech', array[
    'tasks.mine','tasks.notifications','custody.mine','reports.new','maintenance.jobs','projects.requests',
    'evaluations.mine']),
  ('engineer', array[
    'tasks.mine','tasks.notifications','custody.mine','custody.apartments','reports.new',
    'projects.apartments','projects.requests','evaluations.mine']),
  ('special', array['tasks.mine','tasks.notifications','custody.mine','reports.new','evaluations.mine'])
)
insert into public.role_screens (role_id, screen_key, visible)
select r.id, unnest(d.screens), true
from defaults d join public.roles r on r.key = d.role_key
on conflict (role_id, screen_key) do nothing;

-- Role default permissions (admins have everything implicitly) -------------------------
with defaults(role_key, perms) as (values
  ('mgr_maintenance', array[
    'maintenance.view','maintenance.edit','maintenance.approve','maintenance.export',
    'reports.view','reports.approve','reports.export',
    'evaluations.view','evaluations.edit','evaluations.approve',
    'customers.view','customers.export','tasks.view','tasks.edit']),
  ('mgr_projects', array[
    'projects.view','projects.edit','projects.approve','projects.export',
    'custody.view','custody.export','reports.view','reports.approve','reports.export',
    'evaluations.view','evaluations.edit','evaluations.approve','tasks.view','tasks.edit']),
  ('mgr_warehouse', array[
    'warehouse.view','warehouse.edit','warehouse.approve','warehouse.export',
    'custody.view','custody.edit','custody.approve','custody.export',
    'reports.view','reports.approve','reports.export',
    'evaluations.view','evaluations.edit','evaluations.approve','tasks.view','tasks.edit']),
  ('mgr_design', array[
    'projects.view','projects.export','evaluations.view','evaluations.edit','evaluations.approve','tasks.view']),
  ('warehouse_keeper', array['warehouse.view','warehouse.edit','reports.view']),
  ('tools_keeper', array['warehouse.view','warehouse.edit','reports.view'])
)
insert into public.role_permissions (role_id, permission_key)
select r.id, unnest(d.perms)
from defaults d join public.roles r on r.key = d.role_key
on conflict (role_id, permission_key) do nothing;

-- Default settings -------------------------------------------------------------------
-- Durations are in hours: "warn" turns the operation yellow, "late" turns it red.
insert into public.settings (key, value) values
  ('sla', '{
    "handover":         {"warn": 4,  "late": 24},
    "custody_open":     {"warn": 72, "late": 168},
    "material_request": {"warn": 4,  "late": 24},
    "maintenance":      {"warn": 24, "late": 48},
    "approval":         {"warn": 24, "late": 48},
    "incident":         {"warn": 24, "late": 72},
    "evaluation":       {"warn": 72, "late": 168}
  }'::jsonb),
  ('approvals', '{
    "ops": {
      "transfer":         {"required": false, "approver": "manager", "role_key": null},
      "return":           {"required": false, "approver": "manager", "role_key": null},
      "material_request": {"required": true,  "approver": "role",    "role_key": "mgr_projects"},
      "incident":         {"required": true,  "approver": "manager", "role_key": null},
      "maintenance":      {"required": false, "approver": "role",    "role_key": "mgr_maintenance"},
      "correction":       {"required": true,  "approver": "admin",   "role_key": null}
    },
    "material_requests": {"green_auto": true, "approver": "role", "role_key": "mgr_projects"}
  }'::jsonb),
  ('notifications', '{"quiet_from": "22:00", "quiet_to": "07:00", "urgent_overrides": true}'::jsonb),
  ('incidents', '{"photo_required": true}'::jsonb),
  ('features', '{"prices": false, "ai": {"enabled": false, "provider": "anthropic", "monthly_limit": null, "summarize_feedback": false}}'::jsonb),
  ('evaluation', '{"default_cycle": "quarterly"}'::jsonb),
  ('maintenance', '{"problem_types": ["كهرباء", "سباكة", "أخرى"], "portal_daily_limit": 5}'::jsonb)
on conflict (key) do nothing;

-- Departments ---------------------------------------------------------------------------
insert into public.departments (name) values
  ('الإدارة'), ('المستودعات'), ('النقل'), ('الصيانة'), ('المشاريع'), ('التصميم')
on conflict (name) do nothing;
