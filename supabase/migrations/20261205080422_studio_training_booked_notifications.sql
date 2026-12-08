create function private.notify_studio_training_booked()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.notify(c.account, o.id, 'studio_training_booked',
    jsonb_build_object('subject_name', o.name, 'studio_org', o.id, 'session_id', new.id))
  from private.studio_clients c
  join public.organizations o on o.id = c.org and o.deleted_at is null
  join public.organization_members m on m.organization_id = c.org and m.user_id = c.account and m.status = 'active'
  where c.id = coalesce(new.client, (select p.client from private.studio_packages p where p.id = new.package))
    and c.archived_at is null;

  return null;
end;
$$;

revoke execute on function private.notify_studio_training_booked() from public, anon, authenticated;

create trigger notify_studio_training_booked
after insert on private.studio_sessions
for each row when (new.status = 'booked' and new.starts > now())
execute function private.notify_studio_training_booked();
