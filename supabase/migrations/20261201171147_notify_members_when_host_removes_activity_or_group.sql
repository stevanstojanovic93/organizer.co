create or replace function public.archive_tribe(p_tribe uuid, p_reason text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := private.require_user();
  t record;
  is_creator boolean;
  reported boolean;
begin
  select * into t from public.tribes where id = p_tribe and status = 'active' for update;
  if t.id is null then
    perform private.deny('tribe not found');
  end if;
  is_creator := coalesce(t.created_by = uid, false) and public.is_active_member(t.organization_id);
  reported := exists (select 1 from public.reports where subject_type = 'tribe' and subject_id = p_tribe and status = 'open');
  if not is_creator and not (reported and public.is_org_moderator(t.organization_id)) then
    perform private.deny('only authorized creators or moderators handling reports can archive this tribe');
  end if;

  perform set_config('app.system_change', 'on', true);
  update public.tribes set status = 'archived' where id = p_tribe;
  perform set_config('app.system_change', '', true);
  if is_creator then
    perform private.notify(m.user_id, t.organization_id, 'tribe_archived',
      jsonb_build_object('archived_tribe_id', t.id, 'subject_name', t.name))
    from public.tribe_members m
    join public.organization_members om on om.organization_id = t.organization_id
      and om.user_id = m.user_id and om.status = 'active'
    where m.tribe_id = t.id and m.status = 'active';
  else
    update public.reports set status = 'actioned', handled_by = uid, handled_at = now()
     where subject_type = 'tribe' and subject_id = p_tribe and status = 'open';
    perform private.notify(t.leader_id, t.organization_id, 'tribe_archived_by_moderator', jsonb_build_object('tribe_id', p_tribe));
  end if;
  perform private.audit(t.organization_id, 'tribe.archived', 'tribe', p_tribe, jsonb_build_object('name', t.name), jsonb_build_object('reason', p_reason));
end;
$$;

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
  is_owner_host := a.host_id = uid and public.is_active_member(a.organization_id);
  reported := exists (select 1 from public.reports where subject_type = 'activity' and subject_id = p_activity and status = 'open');
  if not is_owner_host and not (reported and public.is_org_moderator(a.organization_id)) then
    perform private.deny('only authorized hosts or moderators handling reports can remove this activity');
  end if;
  perform set_config('app.system_change', 'on', true);
  update public.activities set deleted_at = now(), cancelled_reason = coalesce(p_reason, cancelled_reason) where id = p_activity;
  perform set_config('app.system_change', '', true);
  if is_owner_host then
    if a.status in ('published', 'confirmed', 'full') then
      perform private.notify(recipient.user_id, a.organization_id, 'activity_cancelled',
        jsonb_build_object('removed_activity_id', a.id, 'subject_name', a.title))
      from (
        select p.user_id from public.participations p
          where p.activity_id = a.id and p.status in ('going', 'waitlisted', 'requested')
        union
        select h.user_id from public.activity_hosts h where h.activity_id = a.id
        union
        select i.user_id from public.activity_invites i
          where i.activity_id = a.id and i.accepted is distinct from false
      ) recipient
      join public.organization_members om on om.organization_id = a.organization_id
        and om.user_id = recipient.user_id and om.status = 'active';
    end if;
  else
    update public.reports set status = 'actioned', handled_by = uid, handled_at = now()
     where subject_type = 'activity' and subject_id = p_activity and status = 'open';
    perform private.notify(a.host_id, a.organization_id, 'activity_removed_by_moderator', jsonb_build_object('activity_id', p_activity));
  end if;
  perform private.audit(a.organization_id, 'activity.removed', 'activity', p_activity,
    jsonb_build_object('title', a.title, 'by_host', is_owner_host), jsonb_build_object('reason', p_reason));
end;
$$;
