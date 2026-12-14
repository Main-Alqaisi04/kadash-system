-- Fix: inside the subquery `id` meant evaluations.id, so a participant could not read his own cycle.
drop policy eval_cycles_read on public.evaluation_cycles;
create policy eval_cycles_read on public.evaluation_cycles for select to authenticated
  using (public.is_admin() or exists (select 1 from public.evaluations e where e.cycle_id = evaluation_cycles.id));
