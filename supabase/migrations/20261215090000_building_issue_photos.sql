alter table public.building_issues add column photo_path text unique;

grant select (photo_path), insert (photo_path) on public.building_issues to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'building-issue-photos', 'building-issue-photos', false, 2097152,
  array['image/jpeg', 'image/png', 'image/webp']
);

-- An upload is staged in the resident's folder until it is attached to a report.
create policy "building residents upload their own issue photos" on storage.objects
  for insert to authenticated with check (
    bucket_id = 'building-issue-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and array_length(storage.foldername(name), 1) = 1
    and exists (select 1 from public.building_details)
  );

-- Both building tables enforce actual, active membership through RLS.
create policy "building residents read issue photos" on storage.objects
  for select to authenticated using (
    bucket_id = 'building-issue-photos'
    and (
      ((storage.foldername(name))[1] = (select auth.uid())::text
        and exists (select 1 from public.building_details))
      or exists (select 1 from public.building_issues issue where issue.photo_path = storage.objects.name)
    )
  );

create policy "building residents discard their unattached issue photos" on storage.objects
  for delete to authenticated using (
    bucket_id = 'building-issue-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and exists (select 1 from public.building_details)
    and not exists (select 1 from public.building_issues issue where issue.photo_path = storage.objects.name)
  );

create policy "building reports can attach only their reporter's photos" on public.building_issues
  as restrictive for insert to authenticated with check (
    photo_path is null or (
      (storage.foldername(photo_path))[1] = (select auth.uid())::text
      and exists (
        select 1 from storage.objects photo
        where photo.bucket_id = 'building-issue-photos' and photo.name = photo_path
      )
    )
  );
