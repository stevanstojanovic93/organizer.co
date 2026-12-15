-- The existing row policy limits reporter information to active building members.
grant select (reporter_id) on public.building_issues to authenticated;
