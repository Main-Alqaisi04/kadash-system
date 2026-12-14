-- 0021_v2_layout_prefs (V2 batch A): per-user preferences, role menu order, label overrides, dashboard defaults.

-- Role menu order (user_screens.sort_order already exists): null = registry order.
alter table public.role_screens add column if not exists sort_order int;

-- One row per user: layout mode on the phone, dashboard layout, notification sound (used by batch C).
create table public.user_prefs (
  user_id     uuid primary key references public.users(id) on delete cascade,
  view_mode   text not null default 'mobile' check (view_mode in ('mobile', 'desktop')),
  dashboard   jsonb not null default '{}'::jsonb,   -- {order: [], hidden: [], collapsed: [], bottom: []}
  sound_muted boolean not null default false,
  updated_at  timestamptz not null default now()
);
alter table public.user_prefs enable row level security;
create policy user_prefs_read on public.user_prefs for select to authenticated
  using (user_id = auth.uid() or public.is_admin());
create policy user_prefs_insert on public.user_prefs for insert to authenticated
  with check (user_id = auth.uid() or public.is_admin());
create policy user_prefs_update on public.user_prefs for update to authenticated
  using (user_id = auth.uid() or public.is_admin()) with check (user_id = auth.uid() or public.is_admin());

-- Everyone reads `settings` already (0002); the admin edits these two from the UI.
--   labels:             { "<screen key | card key | section key>": "custom Arabic label" }
--   dashboard_defaults: { "<role key>": {order: [], hidden: [], collapsed: [], bottom: []}, "*": {...} }
insert into public.settings (key, value) values ('labels', '{}'::jsonb), ('dashboard_defaults', '{}'::jsonb)
on conflict (key) do nothing;
