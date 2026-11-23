alter table public.activities add column cover_path text;

create index activities_cover_path_idx on public.activities (cover_path) where cover_path is not null;
create index tribes_cover_path_idx on public.tribes (cover_path) where cover_path is not null;

drop policy "covers: members read" on storage.objects;
drop policy "covers: full members upload" on storage.objects;
drop policy "covers: uploader deletes" on storage.objects;

create policy "covers: upload into own folder" on storage.objects
for insert to authenticated with check (
  bucket_id = 'covers' and (storage.foldername(name))[1] = (select auth.uid())::text
);

create policy "covers: visible with the activity or group" on storage.objects
for select to authenticated using (
  bucket_id = 'covers' and (
    exists (select 1 from public.activities a where a.cover_path = storage.objects.name and a.deleted_at is null)
    or exists (select 1 from public.tribes t where t.cover_path = storage.objects.name and t.status = 'active')
  )
);

-- A client can attach an image it uploaded. Hosts editing an existing row
-- can retain a cover uploaded by another host.
create function public.check_cover_owner() returns trigger
language plpgsql security invoker set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and new.cover_path is not distinct from old.cover_path then
    return new;
  end if;
  if new.cover_path is not null and auth.uid() is not null
     and split_part(new.cover_path, '/', 1) is distinct from auth.uid()::text then
    raise exception 'Cover must belong to the uploader' using errcode = '42501';
  end if;
  return new;
end;
$$;

revoke execute on function public.check_cover_owner() from public, anon, authenticated;

create trigger check_activity_cover_owner before insert or update of cover_path on public.activities
for each row execute function public.check_cover_owner();
create trigger check_tribe_cover_owner before insert or update of cover_path on public.tribes
for each row execute function public.check_cover_owner();

-- Run all occurrences and their invitations in one transaction under ordinary
-- activity RLS. A failed occurrence rolls back the entire publication.
create function public.publish_activity_occurrences(
  p_activity jsonb,
  p_times timestamptz[],
  p_private_details jsonb,
  p_invitees uuid[]
) returns uuid
language plpgsql security invoker set search_path = ''
as $$
declare
  template public.activities := jsonb_populate_record(null::public.activities, p_activity);
  first_id uuid;
  occurrence_id uuid;
  occurrence_time timestamptz;
  deadline_offset interval := template.join_deadline - template.starts_at;
  duration interval := template.ends_at - template.starts_at;
begin
  if p_times is null or cardinality(p_times) > 52
     or cardinality(p_times) <> (select count(distinct starts_at) from unnest(p_times) as times(starts_at))
     or p_times[1] is distinct from template.starts_at then
    raise exception 'Invalid activity schedule' using errcode = '22023';
  end if;

  if cardinality(p_times) = 0 then
    p_times := array[null::timestamptz];
  end if;

  foreach occurrence_time in array p_times loop
    occurrence_id := gen_random_uuid();
    first_id := coalesce(first_id, occurrence_id);
    insert into public.activities (
      id, organization_id, type_id, host_id, tribe_id, title, description, visibility,
      schedule_kind, starts_at, ends_at, location, min_participants, max_participants,
      join_policy, waitlist_enabled, details, status, cover_path, office_id, tags, join_deadline, schema_version
    ) values (
      occurrence_id, template.organization_id, template.type_id, auth.uid(), template.tribe_id,
      template.title, template.description, template.visibility,
      case when occurrence_time is null then 'open'::public.schedule_kind else 'fixed'::public.schedule_kind end,
      occurrence_time, occurrence_time + duration, template.location,
      template.min_participants, template.max_participants, template.join_policy,
      template.waitlist_enabled, template.details, 'published', template.cover_path,
      template.office_id, coalesce(template.tags, '{}'), occurrence_time + deadline_offset, coalesce(template.schema_version, 1)
    );
    if p_private_details <> '{}'::jsonb then
      insert into public.activity_private_details (activity_id, details)
      values (occurrence_id, p_private_details);
    end if;
    if cardinality(p_invitees) > 0 then
      perform public.invite_to_activity(occurrence_id, p_invitees);
    end if;
  end loop;
  return first_id;
end;
$$;

revoke execute on function public.publish_activity_occurrences(jsonb, timestamptz[], jsonb, uuid[]) from public, anon;
grant execute on function public.publish_activity_occurrences(jsonb, timestamptz[], jsonb, uuid[]) to authenticated;
