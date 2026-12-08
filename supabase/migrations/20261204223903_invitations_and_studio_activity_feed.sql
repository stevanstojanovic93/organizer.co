create function private.notify_invitation_accepted()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  invitee uuid := auth.uid();
begin
  if invitee is null then return null; end if;

  insert into public.notifications (user_id, organization_id, type, payload)
  select invitee, o.id, 'organization_invitation_joined',
    jsonb_build_object('organization_id', o.id, 'subject_name', o.name)
  from public.organizations o
  where o.id = new.organization_id and o.deleted_at is null
    and not exists (
      select 1 from public.notification_preferences pref
      where pref.user_id = invitee and pref.trigger = 'organization_invitation_joined'
        and pref.channel = 'in_app' and not pref.enabled
    );

  perform private.notify(m.user_id, o.id, 'organization_invitation_accepted',
    jsonb_build_object('organization_id', o.id, 'subject_name', o.name, 'actor_name', p.display_name))
  from public.organizations o
  join public.organization_members m on m.organization_id = o.id
  join public.profiles p on p.id = invitee
  where o.id = new.organization_id and o.deleted_at is null and m.role = 'owner' and m.status = 'active';

  return null;
end;
$$;

revoke execute on function private.notify_invitation_accepted() from public, anon, authenticated;

create trigger notify_organization_invitation_accepted
after update of accepted_at on public.invitations
for each row when (old.accepted_at is null and new.accepted_at is not null)
execute function private.notify_invitation_accepted();

create function public.my_studio_activity_sessions()
returns table (id uuid, organization_id uuid, organization_name text, logo_path text, starts_at timestamptz, ends_at timestamptz)
language sql stable security definer set search_path = ''
as $$
  with clients as (
    select c.id, c.org
    from private.studio_clients c
    join public.organization_members m on m.organization_id = c.org and m.user_id = c.account
    where c.account = auth.uid() and c.archived_at is null and m.status = 'active'
  ), sessions as (
    select s.id, c.org, s.starts, s.minutes
    from clients c
    join private.studio_packages p on p.client = c.id
    join private.studio_sessions s on s.package = p.id
    where s.status = 'booked'
    union all
    select s.id, c.org, s.starts, s.minutes
    from clients c
    join private.studio_sessions s on s.client = c.id and s.org = c.org
    where s.status = 'booked'
  )
  select s.id, o.id, o.name, o.logo_path, s.starts, s.starts + make_interval(mins => s.minutes)
  from sessions s
  join public.organizations o on o.id = s.org and o.deleted_at is null
  where s.starts + make_interval(mins => s.minutes) > now()
  order by s.starts, s.id;
$$;

revoke execute on function public.my_studio_activity_sessions() from public, anon;
grant execute on function public.my_studio_activity_sessions() to authenticated;
