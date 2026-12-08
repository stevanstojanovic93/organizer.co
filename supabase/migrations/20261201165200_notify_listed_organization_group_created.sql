create function private.notify_listed_organization_group_created()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.notifications (user_id, organization_id, type, payload)
  select m.user_id, new.organization_id, 'organization_group_created',
    jsonb_build_object('tribe_id', new.id, 'subject_name', new.name)
  from public.organization_members m
  join public.organizations o on o.id = m.organization_id and o.deleted_at is null
  where m.organization_id = new.organization_id and m.status = 'active'
    and m.user_id is distinct from new.created_by
    and not exists (
      select 1 from public.notification_preferences p
      where p.user_id = m.user_id and p.trigger = 'organization_group_created'
        and p.channel = 'in_app' and not p.enabled
    );
  return null;
end;
$$;

revoke execute on function private.notify_listed_organization_group_created() from public, anon, authenticated;

create trigger tribes_notify_organization_on_create
  after insert on public.tribes
  for each row when (new.organization_id is not null and new.is_listed and new.status = 'active')
  execute function private.notify_listed_organization_group_created();
