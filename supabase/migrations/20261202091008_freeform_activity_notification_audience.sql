alter table public.activities
  add column notify_office_id uuid,
  add column notify_team_id uuid,
  add constraint activities_one_notification_target check (num_nonnulls(notify_office_id, notify_team_id) <= 1);

create or replace function private.notify_organization_activity_published()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.notify_office_id is not null or new.notify_team_id is not null then
    if not exists (select 1 from public.activity_types t where t.id = new.type_id
        and t.organization_id is null and t.key = 'freeform')
      or (new.notify_office_id is not null and not exists (select 1 from public.offices o
        where o.id = new.notify_office_id and o.organization_id = new.organization_id))
      or (new.notify_team_id is not null and not exists (select 1 from public.tribes t
        where t.id = new.notify_team_id and t.organization_id = new.organization_id
          and t.status = 'active' and public.can_view_tribe(t.id))) then
      raise exception 'Invalid announcement audience' using errcode = '22023';
    end if;
  end if;
  insert into public.notifications (user_id, organization_id, type, payload)
  select m.user_id, new.organization_id, 'organization_activity_published',
    jsonb_build_object('activity_id', new.id, 'activity_title', new.title)
  from public.organization_members m
  join public.organizations o on o.id = m.organization_id and o.deleted_at is null
  where m.organization_id = new.organization_id and m.status = 'active'
    and (new.notify_office_id is null or m.office_id = new.notify_office_id)
    and (new.notify_team_id is null or exists (select 1 from public.tribe_members tm
      where tm.tribe_id = new.notify_team_id and tm.user_id = m.user_id and tm.status = 'active'))
    and m.user_id <> new.host_id
    and not exists (
      select 1 from public.notification_preferences p
      where p.user_id = m.user_id and p.trigger = 'organization_activity_published'
        and p.channel = 'in_app' and not p.enabled
    );
  return null;
end;
$$;

create or replace function public.publish_activity_occurrences(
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
  announce_organization boolean := (p_activity->'notify_organization' = 'true'::jsonb
    or template.notify_office_id is not null or template.notify_team_id is not null)
    and template.visibility = 'organization' and template.tribe_id is null;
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
      join_policy, waitlist_enabled, details, status, cover_path, office_id, tags, join_deadline, schema_version, notify_office_id, notify_team_id, notify_organization
    ) values (
      occurrence_id, template.organization_id, template.type_id, auth.uid(), template.tribe_id,
      template.title, template.description, template.visibility,
      case when occurrence_time is null then 'open'::public.schedule_kind else 'fixed'::public.schedule_kind end,
      occurrence_time,
      case when occurrence_time is null then template.ends_at else occurrence_time + duration end,
      template.location,
      template.min_participants, template.max_participants, template.join_policy,
      template.waitlist_enabled, template.details, 'published', template.cover_path,
      template.office_id, coalesce(template.tags, '{}'), occurrence_time + deadline_offset, coalesce(template.schema_version, 1),
      template.notify_office_id, template.notify_team_id,
      coalesce(announce_organization and occurrence_id = first_id, false)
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
