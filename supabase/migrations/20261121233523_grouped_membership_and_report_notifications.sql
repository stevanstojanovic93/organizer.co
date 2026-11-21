create or replace function public.join_tribe(p_tribe uuid, p_message text default null)
returns public.tribe_member_status
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := private.require_user();
  t record;
  existing public.tribe_member_status;
  next_status public.tribe_member_status;
begin
  select * into t from public.tribes where id = p_tribe and status = 'active' for update;
  if t.id is null or (t.organization_id is not null and not public.is_active_member(t.organization_id)) then
    perform private.deny('tribe not found');
  end if;
  select status into existing from public.tribe_members where tribe_id = p_tribe and user_id = uid;
  if existing = 'banned' then
    perform private.deny('you cannot join this tribe');
  end if;
  if existing in ('active', 'requested') then
    return existing;
  end if;
  if t.join_policy = 'invite' then
    perform private.deny('this tribe is invite-only');
  end if;

  next_status := case when t.join_policy = 'open' then 'active' else 'requested' end;

  insert into public.tribe_members (tribe_id, user_id, organization_id, role, status, message, requested_at)
  values (p_tribe, uid, t.organization_id, 'member', next_status, p_message, now())
  on conflict (tribe_id, user_id) do update
    set status = excluded.status, message = excluded.message, requested_at = now(), decided_by = null, decided_at = null;

  return next_status;
end;
$$;

create or replace function public.join_activity(p_activity uuid, p_note text default null)
returns public.participation_status
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := private.require_user();
  a record;
  going_count integer;
  existing public.participation_status;
  next_status public.participation_status;
begin
  -- Row lock serializes concurrent joins so the activity can never be overbooked.
  select * into a from public.activities where id = p_activity and deleted_at is null for update;
  if a.id is null or not public.can_view_activity(p_activity) or not public.is_full_member(a.organization_id) then
    perform private.deny('activity not found');
  end if;
  if a.status not in ('published', 'confirmed', 'full') then
    perform private.deny('this activity is not open for joining');
  end if;
  if a.join_deadline is not null and a.join_deadline < now() then
    perform private.deny('the join deadline has passed');
  end if;
  if a.join_policy = 'invite' and not exists (
    select 1 from public.activity_invites where activity_id = p_activity and user_id = uid
  ) then
    perform private.deny('this activity is invite-only');
  end if;

  select status into existing from public.participations where activity_id = p_activity and user_id = uid;
  if existing in ('going', 'waitlisted', 'requested') then
    return existing;
  end if;

  select count(*) into going_count from public.participations where activity_id = p_activity and status = 'going';

  if a.join_policy = 'approval' then
    next_status := 'requested';
  elsif a.max_participants is null or going_count < a.max_participants then
    next_status := 'going';
  elsif a.waitlist_enabled then
    next_status := 'waitlisted';
  else
    perform private.deny('this activity is full');
  end if;

  insert into public.participations (activity_id, user_id, organization_id, status, position, note)
  values (p_activity, uid, a.organization_id, next_status,
          case when next_status = 'waitlisted' then extract(epoch from clock_timestamp()) * 1000000 end, p_note)
  on conflict (activity_id, user_id) do update
    set status = excluded.status, position = excluded.position, note = excluded.note, decided_by = null;

  perform private.refresh_activity_status(p_activity);

  return next_status;
end;
$$;

-- Reuse the newest existing row for each recipient, subject and event.
with legacy as (
  select n.id, n.user_id, n.type, n.read_at,
         coalesce(n.payload ->> 'activity_id', n.payload ->> 'tribe_id') as subject,
         coalesce(a.title, t.name) as subject_name,
         n.payload ->> 'user_id' as actor_id, p.display_name,
         row_number() over (
           partition by n.user_id, n.type, coalesce(n.payload ->> 'activity_id', n.payload ->> 'tribe_id')
           order by n.created_at desc, n.id desc
         ) as position
  from public.notifications n
  left join public.activities a on a.id::text = n.payload ->> 'activity_id'
  left join public.tribes t on t.id::text = n.payload ->> 'tribe_id'
  left join public.profiles p on p.id::text = n.payload ->> 'user_id'
  where n.type in ('activity_joined', 'activity_join_request', 'tribe_join_request')
    and coalesce(a.title, t.name) is not null
), grouped as (
  select user_id, type, subject,
         coalesce(jsonb_object_agg(actor_id, display_name order by position desc)
           filter (where display_name is not null), '{}'::jsonb) as actors,
         bool_or(read_at is null) as unread
  from legacy
  group by user_id, type, subject
), removed as (
  delete from public.notifications n using legacy l where n.id = l.id and l.position > 1
)
update public.notifications n
set payload = n.payload || jsonb_build_object('membership_subject_id', l.subject,
      'subject_name', l.subject_name, 'actors', g.actors),
    read_at = case when g.unread then null else n.read_at end
from legacy l join grouped g using (user_id, type, subject)
where n.id = l.id and l.position = 1;

create unique index notifications_membership_subject_idx
  on public.notifications (user_id, type, (payload ->> 'membership_subject_id'))
  where payload ? 'membership_subject_id';

create function private.notify_membership(
  recipient uuid, org uuid, notification_type text, subject_id uuid,
  subject_key text, subject_name text, actor_id uuid, actor_name text
)
returns void
language sql
set search_path = ''
as $$
  insert into public.notifications as n (user_id, organization_id, type, payload, created_at)
  select recipient, org, notification_type, jsonb_build_object(
    subject_key, subject_id, 'membership_subject_id', subject_id, 'subject_name', subject_name,
    'actor_name', actor_name, 'actors', jsonb_build_object(actor_id::text, actor_name)
  ), clock_timestamp()
  where recipient <> actor_id and not exists (
    select 1 from public.notification_preferences np
    where np.user_id = recipient and np.trigger = notification_type and np.channel = 'in_app' and not np.enabled
  )
  on conflict (user_id, type, (payload ->> 'membership_subject_id')) where payload ? 'membership_subject_id'
  do update set
    payload = excluded.payload || jsonb_build_object('actors', (n.payload -> 'actors') || (excluded.payload -> 'actors')),
    read_at = null,
    created_at = clock_timestamp();
$$;

create function private.notify_activity_membership()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  subject_name text;
  actor_name text;
  notification_type text := case when new.status = 'requested' then 'activity_join_request' else 'activity_joined' end;
begin
  if tg_op = 'UPDATE' and old.status = new.status then
    return new;
  end if;

  select title into subject_name from public.activities where id = new.activity_id
    and status in ('published', 'confirmed', 'full') and deleted_at is null;
  if subject_name is null then
    return new;
  end if;
  select display_name into actor_name from public.profiles where id = new.user_id;

  perform private.notify_membership(recipient.user_id, new.organization_id, notification_type, new.activity_id,
    'activity_id', subject_name, new.user_id, actor_name)
  from (
    select user_id from public.activity_hosts where activity_id = new.activity_id
    union
    select user_id from public.participations
      where new.status = 'going' and activity_id = new.activity_id and status = 'going'
  ) recipient
  join public.organization_members m on m.organization_id = new.organization_id
    and m.user_id = recipient.user_id and m.status = 'active'
  order by recipient.user_id;
  return new;
end;
$$;

create trigger notify_activity_membership
  after insert or update of status on public.participations
  for each row when (new.status in ('requested', 'going'))
  execute function private.notify_activity_membership();

create function private.notify_tribe_membership()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  subject_name text;
  actor_name text;
  notification_type text := case when new.status = 'requested' then 'tribe_join_request' else 'tribe_joined' end;
begin
  if tg_op = 'UPDATE' and old.status = new.status then
    return new;
  end if;

  select name into subject_name from public.tribes where id = new.tribe_id and status = 'active';
  if subject_name is null then
    return new;
  end if;
  select display_name into actor_name from public.profiles where id = new.user_id;

  perform private.notify_membership(m.user_id, new.organization_id, notification_type, new.tribe_id,
    'tribe_id', subject_name, new.user_id, actor_name)
  from public.tribe_members m
  where m.tribe_id = new.tribe_id and m.status = 'active'
    and (new.status = 'active' or m.role in ('leader', 'moderator'))
    and (new.organization_id is null or exists (
      select 1 from public.organization_members om
      where om.organization_id = new.organization_id and om.user_id = m.user_id and om.status = 'active'
    ))
  order by m.user_id;
  return new;
end;
$$;

create trigger notify_tribe_membership
  after insert or update of status on public.tribe_members
  for each row when (new.status in ('requested', 'active'))
  execute function private.notify_tribe_membership();

create function private.notify_content_report()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  subject_name text;
begin
  if new.subject_type = 'activity' then
    select title into subject_name from public.activities
    where id = new.subject_id and organization_id = new.organization_id;
  else
    select name into subject_name from public.tribes
    where id = new.subject_id and organization_id = new.organization_id;
  end if;
  if subject_name is null then
    return new;
  end if;

  perform private.notify(m.user_id, new.organization_id, new.subject_type || '_reported',
    jsonb_build_object('report_id', new.id, 'subject_name', subject_name, 'organization_id', new.organization_id))
  from public.organization_members m
  where m.organization_id = new.organization_id and m.status = 'active'
    and m.role in ('owner', 'admin', 'moderator');
  return new;
end;
$$;

create trigger notify_content_report
  after insert on public.reports
  for each row when (new.subject_type in ('activity', 'tribe'))
  execute function private.notify_content_report();

revoke execute on function private.notify_membership(uuid, uuid, text, uuid, text, text, uuid, text) from public, anon, authenticated;
revoke execute on function private.notify_activity_membership() from public, anon, authenticated;
revoke execute on function private.notify_tribe_membership() from public, anon, authenticated;
revoke execute on function private.notify_content_report() from public, anon, authenticated;
