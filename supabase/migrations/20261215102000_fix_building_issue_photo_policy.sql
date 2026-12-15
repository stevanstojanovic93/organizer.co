-- Check the caller's staged upload without invoking Storage policies that read building_issues.
create or replace function private.owns_building_issue_photo(p_path text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (storage.foldername(p_path))[1] = (select auth.uid())::text
    and array_length(storage.foldername(p_path), 1) = 1
    and exists (
      select 1 from storage.objects photo
      where photo.bucket_id = 'building-issue-photos' and photo.name = p_path
    );
$$;

revoke execute on function private.owns_building_issue_photo(text) from public, anon;
grant execute on function private.owns_building_issue_photo(text) to authenticated;

alter policy "building reports can attach only their reporter's photos"
  on public.building_issues
  with check (photo_path is null or private.owns_building_issue_photo(photo_path));
