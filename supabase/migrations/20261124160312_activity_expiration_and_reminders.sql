-- Enforce the explicit end at read and join time, even between cron runs.
create or replace function public.can_view_activity(activity uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.activities a
    where a.id = activity
      and a.deleted_at is null
      and (a.ends_at is null or a.ends_at > now())
      and public.is_active_member(a.organization_id)
      and (
        public.is_activity_host(a.id)
        or (a.status <> 'draft' and (
          a.visibility = 'organization'
          or (a.visibility = 'tribe' and public.is_tribe_member(a.tribe_id))
          or (a.visibility = 'invite' and exists (
            select 1 from public.activity_invites i where i.activity_id = a.id and i.user_id = (select auth.uid())
          ))
          or exists (select 1 from public.participations p where p.activity_id = a.id and p.user_id = (select auth.uid()))
        ))
        or (public.is_org_moderator(a.organization_id) and (
          a.visibility <> 'invite'
          or exists (
            select 1 from public.reports r
            where r.subject_type = 'activity' and r.subject_id = a.id and r.status = 'open'
          )
        ))
      )
  );
$$;

-- Invites ---------------------------------------------------------------------------
-- True when the current user is a host of the activity or is invited to it.
create or replace function public.can_invite_to_activity(activity uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.activities a
    where a.id = activity
      and a.deleted_at is null
      and (a.ends_at is null or a.ends_at > now())
      and a.status not in ('cancelled', 'completed')
      and public.is_active_member(a.organization_id)
      and (
        public.is_activity_host(a.id)
        or exists (select 1 from public.activity_invites i where i.activity_id = a.id and i.user_id = (select auth.uid()))
      )
  );
$$;

alter policy "private details: hosts and going participants read" on public.activity_private_details
  using (
    public.can_view_activity(activity_id)
    and (
      public.is_activity_host(activity_id)
      or exists (
        select 1 from public.participations p
        where p.activity_id = activity_private_details.activity_id
          and p.user_id = (select auth.uid()) and p.status = 'going'
      )
    )
  );

-- An open activity can have an explicit end without a scheduled start.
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
      occurrence_time,
      case when occurrence_time is null then template.ends_at else occurrence_time + duration end,
      template.location,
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

create index activities_expiration_idx on public.activities (ends_at)
  where deleted_at is null and ends_at is not null;

create or replace function public.complete_past_activities()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  expired integer;
  previous_flag text := coalesce(current_setting('app.system_change', true), '');
begin
  perform set_config('app.system_change', 'on', true);
  update public.activities
  set deleted_at = now(),
      status = case when status in ('published', 'confirmed', 'full')
        then 'completed'::public.activity_status else status end
  where deleted_at is null and ends_at <= now();
  get diagnostics expired = row_count;
  perform set_config('app.system_change', previous_flag, true);

  delete from public.activity_private_details d
  using public.activities a
  where a.id = d.activity_id and (a.status in ('completed', 'cancelled') or a.deleted_at is not null);
  return expired;
end;
$$;

-- The previous job was the only writer of "completed". Reopen activities it
-- closed using the former implicit duration, excluding manually removed rows.
do $$
declare
  previous_flag text := coalesce(current_setting('app.system_change', true), '');
begin
  perform set_config('app.system_change', 'on', true);
  with previously_completed as (
    select a.id, (
      select count(*) from public.participations p
      where p.activity_id = a.id and p.status = 'going'
    ) as going
    from public.activities a
    where a.status = 'completed' and a.ends_at is null and a.deleted_at is null
  )
  update public.activities a
  set status = case
    when p.going >= a.max_participants then 'full'
    when p.going >= a.min_participants then 'confirmed'
    else 'published'
  end::public.activity_status
  from previously_completed p
  where a.id = p.id;
  perform set_config('app.system_change', previous_flag, true);
end;
$$;

-- This record outlives the inbox notification so deleting it cannot re-send a push.
create table private.activity_start_reminders (
  activity_id uuid not null references public.activities(id) on delete cascade,
  starts_at timestamptz not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  primary key (activity_id, starts_at, user_id)
);

alter table private.activity_start_reminders enable row level security;
revoke all on private.activity_start_reminders from public, anon, authenticated;

create index activities_reminder_start_idx on public.activities (starts_at)
  where deleted_at is null and status in ('published', 'confirmed', 'full') and starts_at is not null;

create function private.notify_upcoming_activities()
returns integer
language sql
set search_path = ''
as $$
  with due as materialized (
    select a.id, a.organization_id, a.title, a.starts_at
    from public.activities a
    where a.deleted_at is null
      and a.status in ('published', 'confirmed', 'full')
      and a.starts_at > now()
      and a.starts_at <= now() + interval '5 minutes'
    for no key update skip locked
  ), sent as (
    insert into private.activity_start_reminders (activity_id, starts_at, user_id)
    select due.id, due.starts_at, recipient.user_id
    from due
    cross join lateral (
      select p.user_id from public.participations p where p.activity_id = due.id and p.status = 'going'
      union
      select h.user_id from public.activity_hosts h where h.activity_id = due.id
    ) recipient
    join public.organization_members m
      on m.organization_id = due.organization_id and m.user_id = recipient.user_id and m.status = 'active'
    on conflict (activity_id, starts_at, user_id) do nothing
    returning activity_id, starts_at, user_id
  ), notifications as (
    insert into public.notifications (user_id, organization_id, type, payload)
    select sent.user_id, due.organization_id, 'activity_start_reminder', jsonb_build_object(
      'activity_id', due.id,
      'activity_title', due.title,
      'starts_at', due.starts_at,
      'minutes', ceil(extract(epoch from due.starts_at - now()) / 60)::integer
    )
    from sent join due on due.id = sent.activity_id
    returning 1
  )
  select count(*)::integer from notifications;
$$;

revoke execute on function private.notify_upcoming_activities() from public, anon, authenticated;

select cron.schedule('complete-past-activities', '* * * * *', $$select public.complete_past_activities();$$);
select cron.schedule('notify-upcoming-activities', '15 seconds', $$select private.notify_upcoming_activities();$$);
