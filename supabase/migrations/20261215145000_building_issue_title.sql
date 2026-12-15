alter table public.building_issues
  add column if not exists title text
  check (title = btrim(title) and char_length(title) between 1 and 120);

grant select (title), insert (title) on public.building_issues to authenticated;
