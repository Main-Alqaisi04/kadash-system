-- The admin generates and revokes the public portal link from the screen (only its hash is stored).
create policy links_admin_write on public.portal_links for all to authenticated using (public.is_admin()) with check (public.is_admin());
grant insert, update on public.portal_links to authenticated;
