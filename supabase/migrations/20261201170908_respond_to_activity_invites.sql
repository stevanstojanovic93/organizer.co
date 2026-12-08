alter table public.activity_invites add column accepted boolean;

-- Only the invited user can set a response through the RPC below.
alter policy "invites: hosts and invitees invite colleagues" on public.activity_invites
  with check (
    accepted is null
    and invited_by = (select auth.uid())
    and public.can_invite_to_activity(activity_id)
    and exists (
      select 1 from public.activities a
      join public.organization_members m on m.organization_id = a.organization_id
      where a.id = activity_id and m.user_id = activity_invites.user_id and m.status = 'active'
    )
  );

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
          or exists (
            select 1 from public.activity_invites i where i.activity_id = a.id and i.user_id = (select auth.uid())
          )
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
        or (a.visibility = 'invite' and exists (
          select 1 from public.activity_invites i where i.activity_id = a.id and i.user_id = (select auth.uid())
            and i.accepted is distinct from false
        ))
      )
  );
$$;

create function private.join_activity(p_activity uuid, p_note text, p_host_invitation boolean)
returns public.participation_status
language plpgsql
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
  if a.visibility = 'invite' and exists (
    select 1 from public.activity_invites where activity_id = p_activity and user_id = uid and accepted = false
  ) then
    perform private.deny('this invitation was declined');
  end if;
  if a.join_policy = 'invite' and not exists (
    select 1 from public.activity_invites where activity_id = p_activity and user_id = uid and accepted is distinct from false
  ) then
    perform private.deny('this activity is invite-only');
  end if;

  select status into existing from public.participations where activity_id = p_activity and user_id = uid;
  if existing in ('going', 'waitlisted') or (existing = 'requested' and not p_host_invitation) then
    return existing;
  end if;

  select count(*) into going_count from public.participations where activity_id = p_activity and status = 'going';

  if a.join_policy = 'approval' and not p_host_invitation then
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

revoke execute on function private.join_activity(uuid, text, boolean) from public, anon, authenticated;

create or replace function public.join_activity(p_activity uuid, p_note text default null)
returns public.participation_status
language sql security definer set search_path = ''
as $$
  select private.join_activity(p_activity, p_note, false);
$$;

create or replace function private.notify_activity_membership()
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
  where recipient.user_id::text is distinct from current_setting('app.activity_invite_response_host', true)
  order by recipient.user_id;
  return new;
end;
$$;

create function public.respond_to_activity_invite(p_activity uuid, p_accept boolean)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  uid uuid := private.require_user();
  activity public.activities%rowtype;
  invitation public.activity_invites%rowtype;
  host_invitation boolean;
  actor_name text;
  previous_response_host text := coalesce(current_setting('app.activity_invite_response_host', true), '');
begin
  if p_accept is null then
    raise exception 'An invitation response is required' using errcode = '22023';
  end if;

  -- Use the same lock order as joining so concurrent responses cannot claim the same spot.
  select * into activity from public.activities where id = p_activity and deleted_at is null for update;
  if activity.id is null or not public.can_view_activity(p_activity)
    or activity.status not in ('published', 'confirmed', 'full') then
    perform private.deny('activity not found or closed');
  end if;

  select * into invitation from public.activity_invites
    where activity_id = p_activity and user_id = uid for update;
  if not found then
    perform private.deny('activity invitation not found');
  end if;
  if invitation.accepted is not null then
    if invitation.accepted = p_accept then return; end if;
    perform private.deny('activity invitation already answered');
  end if;

  if exists (
    select 1 from public.participations where activity_id = p_activity and user_id = uid
      and status in ('going', 'waitlisted')
  ) then
    perform private.deny('already participating in this activity');
  end if;

  if p_accept then
    select exists (
      select 1 from public.activity_hosts
      where activity_id = p_activity and user_id = invitation.invited_by
    ) into host_invitation;
    perform set_config('app.activity_invite_response_host', activity.host_id::text, true);
    perform private.join_activity(p_activity, null, host_invitation);
    perform set_config('app.activity_invite_response_host', previous_response_host, true);
  else
    update public.participations set status = 'left'
      where activity_id = p_activity and user_id = uid and status = 'requested';
  end if;

  update public.activity_invites set accepted = p_accept where activity_id = p_activity and user_id = uid;
  select display_name into actor_name from public.profiles where id = uid;
  if activity.host_id <> uid then
    perform private.notify(activity.host_id, activity.organization_id,
      case when p_accept then 'activity_invite_accepted' else 'activity_invite_declined' end,
      jsonb_build_object('activity_id', activity.id, 'activity_title', activity.title, 'actor_name', actor_name));
  end if;
end;
$$;

revoke execute on function public.respond_to_activity_invite(uuid, boolean) from public, anon;
grant execute on function public.respond_to_activity_invite(uuid, boolean) to authenticated;
