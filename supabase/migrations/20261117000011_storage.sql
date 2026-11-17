-- Private storage buckets with path-scoped access. Files are served via signed URLs.
--   avatars/<user_id>/<file>          owner writes; colleagues read
--   covers/<organization_id>/<file>   org members read; full members write

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('avatars', 'avatars', false, 2097152, array['image/png', 'image/jpeg', 'image/webp']),
  ('covers', 'covers', false, 5242880, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do nothing;

create policy "avatars: colleagues read" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'avatars'
    and ((storage.foldername(name))[1]::uuid = (select auth.uid())
         or public.shares_org_with((storage.foldername(name))[1]::uuid))
  );

create policy "avatars: owner uploads" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1]::uuid = (select auth.uid()));

create policy "avatars: owner replaces" on storage.objects
  for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1]::uuid = (select auth.uid()));

create policy "avatars: owner deletes" on storage.objects
  for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1]::uuid = (select auth.uid()));

create policy "covers: members read" on storage.objects
  for select to authenticated
  using (bucket_id = 'covers' and public.is_active_member((storage.foldername(name))[1]::uuid));

create policy "covers: full members upload" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'covers' and public.is_full_member((storage.foldername(name))[1]::uuid));

create policy "covers: uploader deletes" on storage.objects
  for delete to authenticated
  using (bucket_id = 'covers' and owner = (select auth.uid()));
