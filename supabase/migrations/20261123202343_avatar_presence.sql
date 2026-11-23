-- The signed-in app shares only online presence on this private topic.
create policy "profile presence: authenticated read" on realtime.messages
  for select to authenticated
  using (extension = 'presence' and (select realtime.topic()) = 'profile-presence');

create policy "profile presence: authenticated track" on realtime.messages
  for insert to authenticated
  with check (extension = 'presence' and (select realtime.topic()) = 'profile-presence');

-- Match the existing profile visibility rule for members of standalone groups.
create policy "avatars: shared standalone group members read" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'avatars'
    and exists (
      select 1 from public.tribe_members tm
      where tm.user_id::text = (storage.foldername(name))[1]
        and tm.organization_id is null
        and tm.status = 'active'
        and public.is_tribe_member(tm.tribe_id)
    )
  );
