-- Closes gaps listed in docs/user-roles-and-flows.md ("Edge cases and gaps").
--
-- 1. Changing capacity recalculates status and promotes the waitlist.
-- 2. A member removed from (or leaving) the organization frees their spots, and the
--    activities they host are cancelled with a notification.
-- 3. Admins suspend and restore members.
-- 4. Org moderators archive a tribe while it has an open report; the leader any time.
-- 5. Verifying an email domain adds colleagues who signed up before.

-- 1. Capacity changes ------------------------------------------------------------------
create or replace function private.on_activity_capacity_changed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.promote_waitlist(new.id);
  perform private.refresh_activity_status(new.id);
  return null;
end;
$$;

create trigger activities_capacity_changed
  after update of max_participants, min_participants on public.activities
  for each row
  when (old.max_participants is distinct from new.max_participants or old.min_participants is distinct from new.min_participants)
  execute function private.on_activity_capacity_changed();

-- 2. Member cleanup ------------------------------------------------------------------
create or replace function private.cleanup_departing_member(p_org uuid, p_user uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  a record;
  p record;
begin
  -- Activities they host: cancelled, everyone involved is notified.
  for a in
    select act.id from public.activities act
    join public.activity_hosts h on h.activity_id = act.id and h.user_id = p_user and h.role = 'host'
    where act.organization_id = p_org and act.status not in ('cancelled', 'completed') and act.deleted_at is null
  loop
    perform set_config('app.system_change', 'on', true);
    update public.activities set status = 'cancelled', cancelled_reason = 'The host left the organization.' where id = a.id;
    perform set_config('app.system_change', '', true);
    for p in select user_id from public.participations
             where activity_id = a.id and user_id <> p_user and status in ('going', 'waitlisted', 'requested') loop
      perform private.notify(p.user_id, p_org, 'activity_cancelled', jsonb_build_object('activity_id', a.id));
    end loop;
  end loop;

  -- Co-host roles end.
  delete from public.activity_hosts h using public.activities act
   where h.activity_id = act.id and act.organization_id = p_org and h.user_id = p_user and h.role = 'co_host';

  -- Their spots are freed and the waitlist moves up.
  for a in
    select pa.activity_id from public.participations pa
    join public.activities act on act.id = pa.activity_id
    where act.organization_id = p_org and pa.user_id = p_user and pa.status in ('going', 'waitlisted', 'requested')
  loop
    update public.participations set status = 'left', position = null where activity_id = a.activity_id and user_id = p_user;
    perform private.promote_waitlist(a.activity_id);
    perform private.refresh_activity_status(a.activity_id);
  end loop;

  delete from public.activity_invites i using public.activities act
   where i.activity_id = act.id and act.organization_id = p_org and i.user_id = p_user;
  delete from public.conversation_members cm using public.conversations c
   where cm.conversation_id = c.id and c.organization_id = p_org and cm.user_id = p_user;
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
  perform private.cleanup_departing_member(p_org, p_user);
  delete from public.tribe_members tm using public.tribes t
   where tm.tribe_id = t.id and t.organization_id = p_org and tm.user_id = p_user;
  delete from public.organization_members where organization_id = p_org and user_id = p_user;
  perform private.audit(p_org, case when p_user = uid then 'member.left' else 'member.removed' end, 'user', p_user,
    jsonb_build_object('role', target_role), null);
end;
$$;

-- 3. Suspend / restore ------------------------------------------------------------------
create or replace function public.set_member_status(p_org uuid, p_user uuid, p_status public.member_status)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := private.require_user();
  target_role public.org_role;
  current_status public.member_status;
begin
  if p_status = 'pending' then
    perform private.deny('choose active or suspended');
  end if;
  if not public.is_org_admin(p_org) then
    perform private.deny('only admins can suspend members');
  end if;
  if p_user = uid then
    perform private.deny('you cannot suspend yourself');
  end if;
  select role, status into target_role, current_status from public.organization_members where organization_id = p_org and user_id = p_user;
  if target_role is null then
    perform private.deny('not a member');
  end if;
  if target_role in ('owner', 'admin') and not public.has_org_role(p_org, array['owner']::public.org_role[]) then
    perform private.deny('only owners can suspend owners and admins');
  end if;
  if current_status = 'pending' then
    perform private.deny('use decide_member_approval() for pending members');
  end if;

  update public.organization_members set status = p_status where organization_id = p_org and user_id = p_user;
  if p_status = 'suspended' then
    perform private.cleanup_departing_member(p_org, p_user);
  end if;
  perform private.audit(p_org, case when p_status = 'suspended' then 'member.suspended' else 'member.restored' end, 'user', p_user,
    jsonb_build_object('status', current_status), jsonb_build_object('status', p_status));
end;
$$;

-- 4. Archive a tribe --------------------------------------------------------------------
create or replace function public.archive_tribe(p_tribe uuid, p_reason text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := private.require_user();
  t record;
  is_leader boolean;
  reported boolean;
begin
  select * into t from public.tribes where id = p_tribe and status = 'active';
  if t.id is null then
    perform private.deny('tribe not found');
  end if;
  is_leader := public.has_tribe_role(p_tribe, array['leader']::public.tribe_role[]);
  reported := exists (select 1 from public.reports where subject_type = 'tribe' and subject_id = p_tribe and status = 'open');
  if not is_leader and not (reported and public.is_org_moderator(t.organization_id)) then
    perform private.deny('only the leader, or a moderator after a report, can archive this tribe');
  end if;

  perform set_config('app.system_change', 'on', true);
  update public.tribes set status = 'archived' where id = p_tribe;
  perform set_config('app.system_change', '', true);
  if not is_leader then
    update public.reports set status = 'actioned', handled_by = uid, handled_at = now()
     where subject_type = 'tribe' and subject_id = p_tribe and status = 'open';
    perform private.notify(t.leader_id, t.organization_id, 'tribe_archived_by_moderator', jsonb_build_object('tribe_id', p_tribe));
  end if;
  perform private.audit(t.organization_id, 'tribe.archived', 'tribe', p_tribe, jsonb_build_object('name', t.name), jsonb_build_object('reason', p_reason));
end;
$$;

-- Archived tribes stay readable to their members (history) but are no longer listed.
-- (can_view_tribe already requires an active organization membership.)

-- 5. Domain verification backfill ---------------------------------------------------------
create or replace function private.on_domain_verified()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  needs_approval boolean;
begin
  if new.verified_at is null or old.verified_at is not null or not new.auto_join then
    return new;
  end if;
  select coalesce((settings ->> 'require_member_approval')::boolean, false) into needs_approval
  from public.organizations where id = new.organization_id;

  insert into public.organization_members (organization_id, user_id, role, status)
  select new.organization_id, u.id, 'member', case when needs_approval then 'pending' else 'active' end::public.member_status
  from auth.users u
  where lower(split_part(coalesce(u.email, ''), '@', 2)) = new.domain
  on conflict (organization_id, user_id) do nothing;
  return new;
end;
$$;

create trigger organization_domains_after_verify
  after update of verified_at on public.organization_domains
  for each row execute function private.on_domain_verified();

revoke execute on function public.set_member_status(uuid, uuid, public.member_status) from public, anon;
grant execute on function public.set_member_status(uuid, uuid, public.member_status) to authenticated;
revoke execute on function public.archive_tribe(uuid, text) from public, anon;
grant execute on function public.archive_tribe(uuid, text) to authenticated;
