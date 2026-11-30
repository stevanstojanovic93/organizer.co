alter table public.organizations
  add column description text check (char_length(description) <= 1000),
  add column is_listed boolean not null default false;
alter type public.conversation_kind add value 'organization';

create table private.organization_presence (
  user_id uuid primary key references auth.users(id) on delete cascade,
  seen_at timestamptz not null
);
alter table private.organization_presence enable row level security;

create function public.touch_organization_presence() returns void
language sql security definer set search_path = '' as $$
  insert into private.organization_presence (user_id, seen_at)
  values (private.require_user(), now())
  on conflict (user_id) do update set seen_at = excluded.seen_at;
$$;

create function public.organization_directory(p_org uuid default null)
returns table (
  id uuid, name text, description text, logo_path text, is_listed boolean,
  member_count integer, online_count integer, group_count integer,
  my_role public.org_role, my_status public.member_status
)
language sql stable security definer set search_path = '' as $$
  select o.id, o.name, o.description, o.logo_path, o.is_listed,
    counts.members, counts.online,
    (select count(*)::integer from public.tribes t where t.organization_id = o.id
      and t.status = 'active' and (t.is_listed or public.can_view_tribe(t.id))),
    me.role, me.status
  from public.organizations o
  left join public.organization_members me on me.organization_id = o.id and me.user_id = (select auth.uid())
  cross join lateral (
    select count(*)::integer as members,
      count(*) filter (where p.seen_at > now() - interval '90 seconds')::integer as online
    from public.organization_members m left join private.organization_presence p on p.user_id = m.user_id
    where m.organization_id = o.id and m.status = 'active'
  ) counts
  where (select auth.uid()) is not null and o.deleted_at is null
    and (o.is_listed or me.status in ('active', 'pending'))
    and (p_org is null or o.id = p_org)
  order by o.name, o.id;
$$;

alter table public.reports drop constraint reports_subject_type_check;
alter table public.reports add constraint reports_subject_type_check
  check (subject_type in ('activity', 'tribe', 'user', 'organization'));

create function public.organization_action(
  p_org uuid, p_action text, p_successor uuid default null,
  p_name text default null, p_description text default null,
  p_listed boolean default null, p_reason text default null,
  p_logo_path text default null
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_user();
  org public.organizations%rowtype;
begin
  select * into org from public.organizations where id = p_org and deleted_at is null for no key update;
  if not found then perform private.deny('organization unavailable'); end if;

  case p_action
    when 'join' then
      if not org.is_listed then perform private.deny('organization unavailable'); end if;
      insert into public.organization_members (organization_id, user_id, role, status)
      values (p_org, uid, 'member', 'pending') on conflict do nothing;
    when 'leave' then
      perform public.remove_member(p_org, uid);
    when 'edit' then
      if not public.has_org_role(p_org, array['owner']::public.org_role[]) then
        perform private.deny('only owners can edit the organization');
      end if;
      update public.organizations set logo_path = p_logo_path, name = trim(p_name), description = nullif(trim(p_description), ''),
        is_listed = p_listed where id = p_org;
    when 'transfer' then
      if not public.has_org_role(p_org, array['owner']::public.org_role[]) or p_successor is null
        or p_successor = uid then perform private.deny('select another active member'); end if;
      update public.organization_members set role = 'owner'
        where organization_id = p_org and user_id = p_successor and status = 'active';
      if not found then perform private.deny('select another active member'); end if;
      perform public.remove_member(p_org, uid);
      perform private.notify(p_successor, p_org, 'organization_ownership_transferred',
        jsonb_build_object('organization_id', p_org, 'subject_name', org.name));
      perform private.audit(p_org, 'member.ownership_transferred', 'user', p_successor, null, null);
    when 'report' then
      if not org.is_listed and not public.is_active_member(p_org) then
        perform private.deny('organization unavailable');
      end if;
      insert into public.reports (organization_id, subject_type, subject_id, reporter_id, reason)
      values (p_org, 'organization', p_org, uid, trim(p_reason)) on conflict do nothing;
    else
      perform private.deny('invalid organization action');
  end case;
end;
$$;

create function private.on_organization_membership_changed() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- Serialize membership synchronization with the initial chat roster.
  perform 1 from public.organizations
    where id = case when tg_op = 'DELETE' then old.organization_id else new.organization_id end
    for share;
  if tg_op = 'DELETE' then
    perform private.set_conversation_member('organization', old.organization_id, old.user_id, false);
    return null;
  end if;
  perform private.set_conversation_member('organization', new.organization_id, new.user_id, new.status = 'active');
  if tg_op = 'UPDATE' and old.status = 'pending' and new.status = 'active' then
    perform private.notify(new.user_id, o.id, 'organization_membership_approved',
      jsonb_build_object('organization_id', o.id, 'subject_name', o.name))
    from public.organizations o where o.id = new.organization_id and o.deleted_at is null;
  end if;
  return null;
end;
$$;
create trigger organization_membership_changed
  after insert or update of status or delete on public.organization_members
  for each row execute function private.on_organization_membership_changed();

create function public.open_organization_chat(p_org uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  conv uuid;
begin
  perform 1 from public.organizations where id = p_org for no key update;
  if not public.is_active_member(p_org) then perform private.deny('organization membership required'); end if;
  insert into public.conversations (organization_id, kind, subject_id)
  values (p_org, 'organization', p_org)
  on conflict (kind, subject_id) do nothing returning id into conv;
  if conv is not null then
    insert into public.conversation_members (conversation_id, user_id)
    select conv, user_id from public.organization_members where organization_id = p_org and status = 'active'
    on conflict do nothing;
  end if;
end;
$$;

revoke execute on function public.touch_organization_presence(), public.organization_directory(uuid),
  public.organization_action(uuid,text,uuid,text,text,boolean,text,text), public.open_organization_chat(uuid)
  from public, anon;
grant execute on function public.touch_organization_presence(), public.organization_directory(uuid),
  public.organization_action(uuid,text,uuid,text,text,boolean,text,text), public.open_organization_chat(uuid)
  to authenticated;
revoke execute on function private.on_organization_membership_changed() from public, anon, authenticated;

-- A moderator reviewing a join request can read the requester's profile.
create policy "profiles: organization moderators read applicants" on public.profiles
for select to authenticated using (
  exists (
    select 1 from public.organization_members m
    where m.user_id = profiles.id and m.status = 'pending'
      and public.is_active_member(m.organization_id) and public.is_org_moderator(m.organization_id)
  )
);

create index organizations_logo_path_idx on public.organizations(logo_path) where logo_path is not null;
create function private.can_read_organization_logo(p_path text) returns boolean
language sql stable security definer set search_path = '' as $$
  select (select auth.uid()) is not null and exists (
    select 1 from public.organizations o where o.logo_path = p_path and o.deleted_at is null
      and (o.is_listed or public.is_active_member(o.id))
  );
$$;
revoke execute on function private.can_read_organization_logo(text) from public, anon;
grant execute on function private.can_read_organization_logo(text) to authenticated;

create policy "covers: visible with the organization" on storage.objects
for select to authenticated using (bucket_id = 'covers' and private.can_read_organization_logo(name));

create function private.notify_organization_report() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.notify(m.user_id, o.id, 'organization_reported',
    jsonb_build_object('report_id', new.id, 'subject_name', o.name, 'organization_id', o.id))
  from public.organizations o join public.organization_members m on m.organization_id = o.id
  where o.id = new.organization_id and m.status = 'active'
    and m.role in ('owner', 'admin', 'moderator') and m.user_id <> new.reporter_id;
  return null;
end;
$$;
revoke execute on function private.notify_organization_report() from public, anon, authenticated;
create trigger notify_organization_report after insert on public.reports
  for each row when (new.subject_type = 'organization')
  execute function private.notify_organization_report();

create or replace function private.notify_tribe_open_activity()
returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and old.status <> 'draft' then return null; end if;

  insert into public.notifications (user_id, organization_id, type, payload)
  select om.user_id, new.organization_id, 'tribe_activity_published',
    jsonb_build_object('activity_id', new.id, 'tribe_id', new.tribe_id, 'activity_title', new.title)
  from public.tribes t
  join public.organizations o on o.id = t.organization_id
  join public.organization_members om on om.organization_id = o.id and om.status = 'active'
  left join public.tribe_members tm on tm.tribe_id = t.id and tm.user_id = om.user_id
  where t.id = new.tribe_id and t.organization_id = new.organization_id
    and t.status = 'active' and o.deleted_at is null and om.user_id <> new.host_id
    and (new.ends_at is null or new.ends_at > now())
    and (tm.status = 'active' or (new.visibility = 'organization' and t.is_listed))
    and not exists (
      select 1 from public.notification_preferences p where p.user_id = om.user_id
        and p.trigger = 'tribe_activity_published' and p.channel = 'in_app' and not p.enabled
    );
  return null;
end;
$$;

create or replace function private.after_message_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  chat_kind public.conversation_kind;
  chat_subject uuid;
  chat_name text;
  notification_payload jsonb;
begin
  update public.conversations
  set last_message_at = greatest(last_message_at, new.created_at)
  where id = new.conversation_id
  returning kind, subject_id into chat_kind, chat_subject;

  select case chat_kind when 'organization' then
    (select o.name from public.organizations o where o.id = chat_subject)
  when 'tribe' then
    (select t.name from public.tribes t where t.id = chat_subject)
  else
    (select a.title from public.activities a where a.id = chat_subject)
  end into chat_name;

  notification_payload := jsonb_build_object(
    'conversation_id', new.conversation_id, 'message_id', new.id,
    'kind', chat_kind, 'subject_id', chat_subject, 'conversation_name', chat_name
  );

  insert into public.notifications (user_id, organization_id, type, payload, created_at)
  select cm.user_id, new.organization_id, 'chat_message', notification_payload, new.created_at
  from public.conversation_members cm
  where cm.conversation_id = new.conversation_id and cm.user_id <> new.author_id
    and (new.organization_id is null or exists (
      select 1 from public.organization_members om
      where om.organization_id = new.organization_id and om.user_id = cm.user_id and om.status = 'active'
    ))
    and (cm.muted_until is null or cm.muted_until <= now())
    and not exists (
      select 1 from private.chat_views v
      where v.conversation_id = cm.conversation_id and v.user_id = cm.user_id and v.expires_at > now()
    )
    and not exists (
      select 1 from public.notification_preferences p
      where p.user_id = cm.user_id and p.trigger = 'chat_message' and p.channel = 'in_app' and not p.enabled
    );
  return new;
end;
$$;

-- Keep direct admin updates subject to the same image ownership check as the editor.
create function private.check_organization_logo_owner() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
begin
  if tg_op = 'UPDATE' and new.logo_path is not distinct from old.logo_path then return new; end if;
  if uid is not null and new.logo_path is not null and not exists (
    select 1 from storage.objects where bucket_id = 'covers' and name = new.logo_path
      and split_part(name, '/', 1) = uid::text
  ) then perform private.deny('invalid organization image'); end if;
  return new;
end;
$$;
revoke execute on function private.check_organization_logo_owner() from public, anon, authenticated;
create trigger organization_logo_owner before insert or update of logo_path on public.organizations
  for each row execute function private.check_organization_logo_owner();
