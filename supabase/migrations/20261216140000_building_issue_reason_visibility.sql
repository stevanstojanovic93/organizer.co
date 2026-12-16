-- The existing issue SELECT policy limits this column to active building members.
grant select (blocking_reason) on public.building_issues to authenticated;

notify pgrst, 'reload schema';
