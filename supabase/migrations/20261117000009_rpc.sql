-- RPC functions for every state change that needs more than one check.
-- All are SECURITY DEFINER with an empty search_path, check permissions explicitly,
-- and write to the audit log where the action matters for moderation.

-- Deleted messages keep a tombstone with an empty body.
alter table public.messages drop constraint messages_body_check;
alter table public.messages add constraint messages_body_check
  check (char_length(body) <= 4000 and (deleted_at is not null or char_length(body) >= 1));

create or replace function private.deny(message text)
returns void
language plpgsql
set search_path = ''
as $$
begin
  raise exception '%', message using errcode = '42501';
end;
$$;

create or replace function private.require_user()
returns uuid
language plpgsql
stable
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    perform private.deny('not authenticated');
  end if;
  return uid;
end;
$$;

-- =============================================================================
-- Organizations and members
-- =============================================================================

create or replace function public.create_organization(p_name text, p_slug text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := private.require_user();
  org uuid;
begin
  insert into public.organizations (name, slug, created_by) values (p_name, p_slug, uid) returning id into org;
  insert into public.organization_members (organization_id, user_id, role, status) values (org, uid, 'owner', 'active');
  perform private.audit(org, 'organization.created', 'organization', org, null, jsonb_build_object('name', p_name, 'slug', p_slug));
  return org;
end;
$$;

create or replace function public.update_my_membership(p_org uuid, p_department text, p_office uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := private.require_user();
begin
  if p_office is not null and not exists (select 1 from public.offices where id = p_office and organization_id = p_org) then
    perform private.deny('office belongs to another organization');
  end if;
  update public.organization_members
     set department = p_department, office_id = p_office
   where organization_id = p_org and user_id = uid;
  if not found then
    perform private.deny('not a member');
  end if;
end;
$$;

-- Leadership of tribes passes to the longest-serving moderator, then member; empty tribes are archived.
create or replace function private.handover_tribes(p_org uuid, p_user uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  t record;
  successor uuid;
begin
  for t in select id from public.tribes where organization_id = p_org and leader_id = p_user and status = 'active' loop
    select tm.user_id into successor
    from public.tribe_members tm
    where tm.tribe_id = t.id and tm.status = 'active' and tm.user_id <> p_user
    order by (tm.role = 'moderator') desc, tm.decided_at nulls last, tm.requested_at
    limit 1;

    perform set_config('app.system_change', 'on', true);
    if successor is null then
      update public.tribes set status = 'archived' where id = t.id;
    else
      update public.tribe_members set role = 'member' where tribe_id = t.id and user_id = p_user;
      update public.tribe_members set role = 'leader' where tribe_id = t.id and user_id = successor;
      update public.tribes set leader_id = successor where id = t.id;
      perform private.notify(successor, p_org, 'tribe_leadership_received', jsonb_build_object('tribe_id', t.id));
    end if;
    perform set_config('app.system_change', '', true);
  end loop;
end;
$$;

create or replace function public.set_member_role(p_org uuid, p_user uuid, p_role public.org_role)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := private.require_user();
  current_role_value public.org_role;
  caller_is_owner boolean := public.has_org_role(p_org, array['owner']::public.org_role[]);
begin
  if not public.is_org_admin(p_org) then
    perform private.deny('only admins can change roles');
  end if;
  select role into current_role_value from public.organization_members where organization_id = p_org and user_id = p_user;
  if current_role_value is null then
    perform private.deny('not a member');
  end if;
  if (p_role in ('owner', 'admin') or current_role_value in ('owner', 'admin')) and not caller_is_owner then
    perform private.deny('only owners can grant or change owner and admin roles');
  end if;
  if current_role_value = 'owner' and p_role <> 'owner' and (
    select count(*) from public.organization_members where organization_id = p_org and role = 'owner' and status = 'active'
  ) <= 1 then
    perform private.deny('an organization needs at least one owner');
  end if;

  update public.organization_members set role = p_role where organization_id = p_org and user_id = p_user;
  perform private.audit(p_org, 'member.role_changed', 'user', p_user,
    jsonb_build_object('role', current_role_value), jsonb_build_object('role', p_role));
end;
$$;

create or replace function public.remove_member(p_org uuid, p_user uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := private.require_user();
  target_role public.org_role;
begin
  select role into target_role from public.organization_members where organization_id = p_org and user_id = p_user;
  if target_role is null then
    perform private.deny('not a member');
  end if;
  -- Members may leave on their own; otherwise admins remove (owners only by owners).
  if p_user <> uid then
    if not public.is_org_admin(p_org) then
      perform private.deny('only admins can remove members');
    end if;
    if target_role in ('owner', 'admin') and not public.has_org_role(p_org, array['owner']::public.org_role[]) then
      perform private.deny('only owners can remove owners and admins');
    end if;
  end if;
  if target_role = 'owner' and (
    select count(*) from public.organization_members where organization_id = p_org and role = 'owner' and status = 'active'
  ) <= 1 then
    perform private.deny('transfer ownership before leaving');
  end if;

  perform private.handover_tribes(p_org, p_user);
  delete from public.tribe_members tm using public.tribes t
   where tm.tribe_id = t.id and t.organization_id = p_org and tm.user_id = p_user;
  delete from public.organization_members where organization_id = p_org and user_id = p_user;
  perform private.audit(p_org, case when p_user = uid then 'member.left' else 'member.removed' end, 'user', p_user,
    jsonb_build_object('role', target_role), null);
end;
$$;

create or replace function public.decide_member_approval(p_org uuid, p_user uuid, p_approve boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := private.require_user();
begin
  if not public.is_org_moderator(p_org) then
    perform private.deny('only moderators can approve members');
  end if;
  if p_approve then
    update public.organization_members set status = 'active' where organization_id = p_org and user_id = p_user and status = 'pending';
  else
    delete from public.organization_members where organization_id = p_org and user_id = p_user and status = 'pending';
  end if;
  if not found then
    perform private.deny('no pending membership');
  end if;
  perform private.audit(p_org, case when p_approve then 'member.approved' else 'member.rejected' end, 'user', p_user, null, null);
end;
$$;

-- Returns the raw invite token once; only its hash is stored. The send-invite Edge
-- Function emails the link.
create or replace function public.create_invitation(p_org uuid, p_email text, p_role public.org_role default 'member')
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := private.require_user();
  raw_token text := encode(extensions.gen_random_bytes(32), 'hex');
begin
  if not public.is_org_admin(p_org) then
    perform private.deny('only admins can invite');
  end if;
  if p_role = 'owner' then
    perform private.deny('owners cannot be invited directly');
  end if;
  insert into public.invitations (organization_id, email, role, token_hash, invited_by)
  values (p_org, lower(trim(p_email)), p_role, encode(extensions.digest(raw_token, 'sha256'), 'hex'), uid);
  perform private.audit(p_org, 'invitation.created', 'invitation', null, null, jsonb_build_object('email', lower(trim(p_email)), 'role', p_role));
  return raw_token;
end;
$$;

create or replace function public.accept_invitation(p_token text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := private.require_user();
  inv record;
  user_email text;
begin
  select email into user_email from auth.users where id = uid;
  select * into inv from public.invitations
   where token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex')
     and accepted_at is null and expires_at > now()
   for update;
  if inv.id is null then
    perform private.deny('invitation is invalid or expired');
  end if;
  if lower(user_email) <> inv.email then
    perform private.deny('invitation was sent to another email address');
  end if;
  insert into public.organization_members (organization_id, user_id, role, status)
  values (inv.organization_id, uid, inv.role, 'active')
  on conflict (organization_id, user_id) do update set status = 'active';
  update public.invitations set accepted_at = now() where id = inv.id;
  perform private.audit(inv.organization_id, 'invitation.accepted', 'user', uid, null, null);
  return inv.organization_id;
end;
$$;

-- =============================================================================
-- Tribes
-- =============================================================================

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
  m record;
begin
  select * into t from public.tribes where id = p_tribe and status = 'active';
  if t.id is null or not public.is_active_member(t.organization_id) then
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

  if next_status = 'requested' then
    for m in select user_id from public.tribe_members
             where tribe_id = p_tribe and status = 'active' and role in ('leader', 'moderator') loop
      perform private.notify(m.user_id, t.organization_id, 'tribe_join_request',
        jsonb_build_object('tribe_id', p_tribe, 'user_id', uid));
    end loop;
  end if;
  return next_status;
end;
$$;

create or replace function public.decide_tribe_request(p_tribe uuid, p_user uuid, p_accept boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := private.require_user();
  org uuid;
begin
  if not public.has_tribe_role(p_tribe, array['leader', 'moderator']::public.tribe_role[]) then
    perform private.deny('only the leader or moderators can decide');
  end if;
  update public.tribe_members
     set status = case when p_accept then 'active' else 'declined' end::public.tribe_member_status,
         decided_by = uid, decided_at = now()
   where tribe_id = p_tribe and user_id = p_user and status = 'requested'
  returning organization_id into org;
  if org is null then
    perform private.deny('no pending request');
  end if;
  perform private.notify(p_user, org, case when p_accept then 'tribe_request_accepted' else 'tribe_request_declined' end,
    jsonb_build_object('tribe_id', p_tribe));
end;
$$;

create or replace function public.leave_tribe(p_tribe uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := private.require_user();
begin
  if public.has_tribe_role(p_tribe, array['leader']::public.tribe_role[]) then
    perform private.deny('transfer leadership before leaving');
  end if;
  delete from public.tribe_members where tribe_id = p_tribe and user_id = uid and status in ('active', 'requested');
end;
$$;

create or replace function public.set_tribe_member_role(p_tribe uuid, p_user uuid, p_role public.tribe_role)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := private.require_user();
  org uuid;
begin
  if not public.has_tribe_role(p_tribe, array['leader']::public.tribe_role[]) then
    perform private.deny('only the leader can change roles');
  end if;
  if p_role = 'leader' then
    perform private.deny('use transfer_tribe_leadership()');
  end if;
  update public.tribe_members set role = p_role
   where tribe_id = p_tribe and user_id = p_user and status = 'active' and role <> 'leader'
  returning organization_id into org;
  if org is null then
    perform private.deny('not an active member');
  end if;
  perform private.audit(org, 'tribe.role_changed', 'tribe', p_tribe, null, jsonb_build_object('user_id', p_user, 'role', p_role));
end;
$$;

create or replace function public.remove_tribe_member(p_tribe uuid, p_user uuid, p_ban boolean default false)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := private.require_user();
  target_role public.tribe_role;
  org uuid;
  caller_is_leader boolean := public.has_tribe_role(p_tribe, array['leader']::public.tribe_role[]);
begin
  select role, organization_id into target_role, org from public.tribe_members where tribe_id = p_tribe and user_id = p_user;
  if target_role is null then
    perform private.deny('not a member');
  end if;
  if target_role = 'leader' then
    perform private.deny('the leader cannot be removed');
  end if;
  if not (caller_is_leader or (public.has_tribe_role(p_tribe, array['moderator']::public.tribe_role[]) and target_role = 'member')) then
    perform private.deny('not allowed to remove this member');
  end if;
  if p_ban then
    update public.tribe_members set status = 'banned', role = 'member', decided_by = uid, decided_at = now()
     where tribe_id = p_tribe and user_id = p_user;
  else
    delete from public.tribe_members where tribe_id = p_tribe and user_id = p_user;
  end if;
  perform private.audit(org, case when p_ban then 'tribe.member_banned' else 'tribe.member_removed' end, 'tribe', p_tribe,
    null, jsonb_build_object('user_id', p_user));
end;
$$;

create or replace function public.transfer_tribe_leadership(p_tribe uuid, p_new_leader uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := private.require_user();
  org uuid;
begin
  if not public.has_tribe_role(p_tribe, array['leader']::public.tribe_role[]) then
    perform private.deny('only the leader can transfer leadership');
  end if;
  select organization_id into org from public.tribe_members where tribe_id = p_tribe and user_id = p_new_leader and status = 'active';
  if org is null then
    perform private.deny('the new leader must be an active member');
  end if;
  perform set_config('app.system_change', 'on', true);
  update public.tribe_members set role = 'moderator' where tribe_id = p_tribe and user_id = uid;
  update public.tribe_members set role = 'leader' where tribe_id = p_tribe and user_id = p_new_leader;
  update public.tribes set leader_id = p_new_leader where id = p_tribe;
  perform set_config('app.system_change', '', true);
  perform private.notify(p_new_leader, org, 'tribe_leadership_received', jsonb_build_object('tribe_id', p_tribe));
  perform private.audit(org, 'tribe.leadership_transferred', 'tribe', p_tribe,
    jsonb_build_object('leader_id', uid), jsonb_build_object('leader_id', p_new_leader));
end;
$$;

-- =============================================================================
-- Activities
-- =============================================================================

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
  h record;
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

  for h in select user_id from public.activity_hosts where activity_id = p_activity loop
    perform private.notify(h.user_id, a.organization_id,
      case when next_status = 'requested' then 'activity_join_request' else 'activity_joined' end,
      jsonb_build_object('activity_id', p_activity, 'user_id', uid));
  end loop;

  return next_status;
end;
$$;

-- Moves the earliest waitlisted participants into free spots.
create or replace function private.promote_waitlist(p_activity uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  a record;
  going_count integer;
  next_user uuid;
begin
  select id, organization_id, max_participants into a from public.activities where id = p_activity;
  loop
    select count(*) into going_count from public.participations where activity_id = p_activity and status = 'going';
    exit when a.max_participants is not null and going_count >= a.max_participants;
    select user_id into next_user from public.participations
     where activity_id = p_activity and status = 'waitlisted' order by position limit 1;
    exit when next_user is null;
    update public.participations set status = 'going', position = null where activity_id = p_activity and user_id = next_user;
    perform private.notify(next_user, a.organization_id, 'activity_waitlist_promoted', jsonb_build_object('activity_id', p_activity));
    next_user := null;
  end loop;
end;
$$;

create or replace function public.leave_activity(p_activity uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := private.require_user();
begin
  perform 1 from public.activities where id = p_activity for update;
  if exists (select 1 from public.activity_hosts where activity_id = p_activity and user_id = uid and role = 'host') then
    perform private.deny('the host cannot leave; cancel the activity instead');
  end if;
  update public.participations set status = 'left', position = null
   where activity_id = p_activity and user_id = uid and status in ('going', 'waitlisted', 'requested');
  perform private.promote_waitlist(p_activity);
  perform private.refresh_activity_status(p_activity);
end;
$$;

create or replace function public.decide_participation(p_activity uuid, p_user uuid, p_accept boolean)
returns public.participation_status
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := private.require_user();
  a record;
  going_count integer;
  next_status public.participation_status;
begin
  select * into a from public.activities where id = p_activity and deleted_at is null for update;
  if a.id is null or not public.is_activity_host(p_activity) then
    perform private.deny('only hosts can decide');
  end if;
  if not exists (select 1 from public.participations where activity_id = p_activity and user_id = p_user and status = 'requested') then
    perform private.deny('no pending request');
  end if;
  select count(*) into going_count from public.participations where activity_id = p_activity and status = 'going';
  next_status := case
    when not p_accept then 'declined'
    when a.max_participants is null or going_count < a.max_participants then 'going'
    else 'waitlisted'
  end;
  update public.participations
     set status = next_status, decided_by = uid,
         position = case when next_status = 'waitlisted' then extract(epoch from clock_timestamp()) * 1000000 end
   where activity_id = p_activity and user_id = p_user;
  perform private.refresh_activity_status(p_activity);
  perform private.notify(p_user, a.organization_id,
    case when p_accept then 'activity_request_accepted' else 'activity_request_declined' end,
    jsonb_build_object('activity_id', p_activity, 'status', next_status));
  return next_status;
end;
$$;

create or replace function public.cancel_activity(p_activity uuid, p_reason text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := private.require_user();
  a record;
  p record;
begin
  select * into a from public.activities where id = p_activity and deleted_at is null for update;
  if a.id is null or not exists (
    select 1 from public.activity_hosts where activity_id = p_activity and user_id = uid and role = 'host'
  ) then
    perform private.deny('only the host can cancel');
  end if;
  if a.status in ('cancelled', 'completed') then
    perform private.deny('activity is already closed');
  end if;
  perform set_config('app.system_change', 'on', true);
  update public.activities set status = 'cancelled', cancelled_reason = p_reason where id = p_activity;
  perform set_config('app.system_change', '', true);
  for p in select user_id from public.participations where activity_id = p_activity and status in ('going', 'waitlisted', 'requested') loop
    perform private.notify(p.user_id, a.organization_id, 'activity_cancelled', jsonb_build_object('activity_id', p_activity));
  end loop;
end;
$$;

-- Hosts may delete their own activity. Moderators (org, or the tribe's leader and
-- moderators) may remove an activity only after it has been reported.
create or replace function public.remove_activity(p_activity uuid, p_reason text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := private.require_user();
  a record;
  is_owner_host boolean;
  reported boolean;
begin
  select * into a from public.activities where id = p_activity and deleted_at is null for update;
  if a.id is null then
    perform private.deny('activity not found');
  end if;
  is_owner_host := exists (select 1 from public.activity_hosts where activity_id = p_activity and user_id = uid and role = 'host');
  reported := exists (select 1 from public.reports where subject_type = 'activity' and subject_id = p_activity and status = 'open');
  if not is_owner_host and not (reported and (
    public.is_org_moderator(a.organization_id)
    or (a.tribe_id is not null and public.has_tribe_role(a.tribe_id, array['leader', 'moderator']::public.tribe_role[]))
  )) then
    perform private.deny('only the host, or a moderator after a report, can remove this activity');
  end if;
  perform set_config('app.system_change', 'on', true);
  update public.activities set deleted_at = now(), cancelled_reason = coalesce(p_reason, cancelled_reason) where id = p_activity;
  perform set_config('app.system_change', '', true);
  if not is_owner_host then
    update public.reports set status = 'actioned', handled_by = uid, handled_at = now()
     where subject_type = 'activity' and subject_id = p_activity and status = 'open';
    perform private.notify(a.host_id, a.organization_id, 'activity_removed_by_moderator', jsonb_build_object('activity_id', p_activity));
  end if;
  perform private.audit(a.organization_id, 'activity.removed', 'activity', p_activity,
    jsonb_build_object('title', a.title, 'by_host', is_owner_host), jsonb_build_object('reason', p_reason));
end;
$$;

create or replace function public.add_co_host(p_activity uuid, p_user uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := private.require_user();
  org uuid;
begin
  if not exists (select 1 from public.activity_hosts where activity_id = p_activity and user_id = uid and role = 'host') then
    perform private.deny('only the host can add co-hosts');
  end if;
  select a.organization_id into org from public.activities a
   join public.organization_members m on m.organization_id = a.organization_id and m.user_id = p_user and m.status = 'active'
   where a.id = p_activity;
  if org is null then
    perform private.deny('co-host must be a member of the organization');
  end if;
  insert into public.activity_hosts (activity_id, user_id, role) values (p_activity, p_user, 'co_host') on conflict do nothing;
  perform private.notify(p_user, org, 'activity_co_host_added', jsonb_build_object('activity_id', p_activity));
end;
$$;

create or replace function public.remove_co_host(p_activity uuid, p_user uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := private.require_user();
begin
  if not exists (select 1 from public.activity_hosts where activity_id = p_activity and user_id = uid and role = 'host') then
    perform private.deny('only the host can remove co-hosts');
  end if;
  delete from public.activity_hosts where activity_id = p_activity and user_id = p_user and role = 'co_host';
end;
$$;

-- =============================================================================
-- Chat moderation, reports, custom activity types
-- =============================================================================

create or replace function public.delete_message(p_message uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := private.require_user();
  m record;
  allowed boolean;
begin
  select msg.*, c.kind, c.subject_id into m
  from public.messages msg join public.conversations c on c.id = msg.conversation_id
  where msg.id = p_message and msg.deleted_at is null;
  if m.id is null then
    perform private.deny('message not found');
  end if;
  allowed := m.author_id = uid
    or (m.kind = 'tribe' and public.has_tribe_role(m.subject_id, array['leader', 'moderator']::public.tribe_role[]))
    or (m.kind = 'activity' and public.is_activity_host(m.subject_id))
    or (public.is_org_moderator(m.organization_id) and exists (
          select 1 from public.message_reports r where r.message_id = p_message and r.status = 'open'));
  if not allowed then
    perform private.deny('not allowed to delete this message');
  end if;
  perform set_config('app.system_change', 'on', true);
  update public.messages set body = '', deleted_at = now(), deleted_by = uid where id = p_message;
  perform set_config('app.system_change', '', true);
  if m.author_id <> uid then
    update public.message_reports set status = 'actioned', handled_by = uid, handled_at = now()
     where message_id = p_message and status = 'open';
    perform private.audit(m.organization_id, 'message.deleted_by_moderator', 'message', p_message,
      jsonb_build_object('author_id', m.author_id), null);
  end if;
end;
$$;

create or replace function public.handle_report(p_report uuid, p_status public.report_status)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := private.require_user();
  org uuid;
begin
  if p_status = 'open' then
    perform private.deny('choose actioned or dismissed');
  end if;
  select organization_id into org from public.reports where id = p_report;
  if org is null or not public.is_org_moderator(org) then
    perform private.deny('only moderators handle reports');
  end if;
  update public.reports set status = p_status, handled_by = uid, handled_at = now() where id = p_report;
  perform private.audit(org, 'report.handled', 'report', p_report, null, jsonb_build_object('status', p_status));
end;
$$;

create or replace function public.decide_activity_type(p_type uuid, p_approve boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := private.require_user();
  t record;
begin
  select * into t from public.activity_types where id = p_type and status = 'pending';
  if t.id is null or t.organization_id is null or not public.is_org_admin(t.organization_id) then
    perform private.deny('only admins can decide on custom activity types');
  end if;
  update public.activity_types set status = case when p_approve then 'active' else 'archived' end::public.record_status where id = p_type;
  if t.created_by is not null then
    perform private.notify(t.created_by, t.organization_id,
      case when p_approve then 'activity_type_approved' else 'activity_type_rejected' end, jsonb_build_object('type_id', p_type));
  end if;
  perform private.audit(t.organization_id, case when p_approve then 'activity_type.approved' else 'activity_type.rejected' end,
    'activity_type', p_type, null, null);
end;
$$;

-- A member proposing a custom type opens an approval for the admins.
create or replace function private.on_activity_type_proposed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'pending' and new.organization_id is not null then
    insert into public.approvals (organization_id, subject_type, subject_id, requested_by)
    values (new.organization_id, 'activity_type', new.id, new.created_by);
  end if;
  return new;
end;
$$;

create trigger activity_types_after_insert
  after insert on public.activity_types
  for each row execute function private.on_activity_type_proposed();

-- =============================================================================
-- Scheduled jobs (service role only; run by pg_cron)
-- =============================================================================

create or replace function public.complete_past_activities()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  n integer;
begin
  perform set_config('app.system_change', 'on', true);
  update public.activities
     set status = 'completed'
   where status in ('published', 'confirmed', 'full')
     and deleted_at is null
     and coalesce(ends_at, starts_at + interval '3 hours') < now();
  get diagnostics n = row_count;
  perform set_config('app.system_change', '', true);
  -- Data minimisation: private details (e.g. home addresses) are deleted after the event.
  delete from public.activity_private_details d
   using public.activities a
   where a.id = d.activity_id and (a.status in ('completed', 'cancelled') or a.deleted_at is not null);
  return n;
end;
$$;

-- Functions are executable by PUBLIC by default; restrict them to signed-in users,
-- and the scheduled job to the service role only.
revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated;
revoke execute on function public.complete_past_activities() from authenticated;
grant execute on function public.complete_past_activities() to service_role;
alter default privileges in schema public revoke execute on functions from public;
