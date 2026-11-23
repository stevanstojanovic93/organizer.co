-- Storage inserts return the new row before an activity or group references it.
create policy "covers: uploader reads own uploads" on storage.objects
for select to authenticated using (
  bucket_id = 'covers' and owner_id = (select auth.uid())::text
);

alter table public.tribes add column created_by uuid references auth.users (id) on delete set null;

-- The creation trigger enrolled the original leader in the same transaction.
-- Leave unknown creators unset instead of granting deletion to a successor.
with original_members as (
  select t.id, array_agg(m.user_id) as users
  from public.tribes t
  join public.tribe_members m on m.tribe_id = t.id
    and m.requested_at = t.created_at
    and m.decided_at = t.created_at
    and m.decided_by = m.user_id
  where t.organization_id is not null
  group by t.id
  having count(*) = 1
)
update public.tribes t set created_by = original_members.users[1]
from original_members where t.id = original_members.id;

create function private.set_tribe_creator() returns trigger
language plpgsql security invoker set search_path = ''
as $$
begin
  new.created_by := new.leader_id;
  return new;
end;
$$;

create trigger tribes_set_creator before insert on public.tribes
for each row execute function private.set_tribe_creator();

create or replace function private.guard_tribe_update()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  system_change boolean := coalesce(current_setting('app.system_change', true), '') = 'on';
begin
  if new.organization_id is distinct from old.organization_id then
    raise exception 'organization_id is immutable' using errcode = '42501';
  end if;
  if new.created_by is distinct from old.created_by and
     not (new.created_by is null and pg_trigger_depth() > 1) then
    raise exception 'created_by is immutable' using errcode = '42501';
  end if;
  if new.leader_id is distinct from old.leader_id and not system_change then
    raise exception 'use transfer_tribe_leadership()' using errcode = '42501';
  end if;
  if new.status is distinct from old.status and not system_change then
    raise exception 'use archive_tribe()' using errcode = '42501';
  end if;
  return new;
end;
$$;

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
  if not is_creator then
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
  if not is_owner_host then
    update public.reports set status = 'actioned', handled_by = uid, handled_at = now()
     where subject_type = 'activity' and subject_id = p_activity and status = 'open';
    perform private.notify(a.host_id, a.organization_id, 'activity_removed_by_moderator', jsonb_build_object('activity_id', p_activity));
  end if;
  perform private.audit(a.organization_id, 'activity.removed', 'activity', p_activity,
    jsonb_build_object('title', a.title, 'by_host', is_owner_host), jsonb_build_object('reason', p_reason));
end;
$$;
