-- Announce newly published open activities to the other active tribe members.
create function private.notify_tribe_open_activity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and old.status <> 'draft' then
    return null;
  end if;

  insert into public.notifications (user_id, organization_id, type, payload)
  select tm.user_id, new.organization_id, 'tribe_activity_published',
    jsonb_build_object('activity_id', new.id, 'tribe_id', new.tribe_id, 'activity_title', new.title)
  from public.tribe_members tm
  join public.tribes t on t.id = tm.tribe_id and t.organization_id = tm.organization_id
  join public.organizations o on o.id = t.organization_id
  join public.organization_members om
    on om.organization_id = t.organization_id and om.user_id = tm.user_id
  where tm.tribe_id = new.tribe_id and t.organization_id = new.organization_id
    and t.status = 'active' and o.deleted_at is null
    and tm.status = 'active' and om.status = 'active' and tm.user_id <> new.host_id
    and not exists (
      select 1 from public.notification_preferences p
      where p.user_id = tm.user_id and p.trigger = 'tribe_activity_published'
        and p.channel = 'in_app' and not p.enabled
    );
  return null;
end;
$$;

revoke execute on function private.notify_tribe_open_activity() from public, anon, authenticated;

create trigger activities_notify_tribe_on_publish
  after insert or update of status on public.activities
  for each row
  when (
    new.status = 'published' and new.join_policy = 'open' and new.tribe_id is not null
    and new.visibility in ('tribe', 'organization') and new.deleted_at is null
  )
  execute function private.notify_tribe_open_activity();
