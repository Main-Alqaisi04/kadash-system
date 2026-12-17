-- R1 fixes (items 28, 73): a smaller font size and the high-contrast "sun mode", both saved per user.
alter table public.user_prefs drop constraint if exists user_prefs_font_size_check;
alter table public.user_prefs add constraint user_prefs_font_size_check check (font_size in ('small', 'normal', 'large', 'xlarge'));
alter table public.user_prefs add column if not exists sun_mode boolean not null default false;
