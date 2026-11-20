-- The initial standalone groups are listed and open to signed-in users.
alter table public.tribes
  alter column organization_id drop not null,
  alter column leader_id drop not null,
  add constraint tribes_scope_check check (
    (organization_id is not null and leader_id is not null)
    or (organization_id is null and leader_id is null and is_listed and join_policy = 'open')
  );

create unique index tribes_standalone_slug_idx on public.tribes (slug)
  where organization_id is null;

alter table public.tribe_members alter column organization_id drop not null;
alter table public.conversations alter column organization_id drop not null;
alter table public.messages alter column organization_id drop not null;
alter table public.message_reports alter column organization_id drop not null;

create or replace function public.can_view_tribe(tribe uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.tribes t
    where t.id = tribe
      and (select auth.uid()) is not null
      and (
        (t.organization_id is null and t.status = 'active' and t.is_listed)
        or (
          public.is_active_member(t.organization_id)
          and (t.is_listed or public.is_tribe_member(t.id) or public.is_org_moderator(t.organization_id))
        )
      )
  );
$$;

create or replace function private.on_tribe_created()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.leader_id is null then
    return new;
  end if;
  insert into public.tribe_members (tribe_id, user_id, organization_id, role, status, decided_by, decided_at)
  values (new.id, new.leader_id, new.organization_id, 'leader', 'active', new.leader_id, now());
  return new;
end;
$$;

create or replace function private.guard_tribe_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.organization_id is distinct from old.organization_id then
    raise exception 'organization_id is immutable' using errcode = '42501';
  end if;
  if new.leader_id is distinct from old.leader_id and coalesce(current_setting('app.system_change', true), '') <> 'on' then
    raise exception 'use transfer_tribe_leadership()' using errcode = '42501';
  end if;
  return new;
end;
$$;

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
  if t.id is null or (t.organization_id is not null and not public.is_active_member(t.organization_id)) then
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

alter policy "tribe members: visible with the tribe" on public.tribe_members
  using (
    user_id = (select auth.uid())
    or (organization_id is not null and public.can_view_tribe(tribe_id))
    or (organization_id is null and status = 'active' and public.is_tribe_member(tribe_id))
  );

create policy "profiles: read shared standalone group members" on public.profiles
  for select to authenticated using (
    exists (
      select 1 from public.tribe_members tm
      where tm.user_id = profiles.id and tm.organization_id is null
        and tm.status = 'active' and public.is_tribe_member(tm.tribe_id)
    )
  );

create or replace function private.before_message_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if coalesce(current_setting('app.system_change', true), '') <> 'on' then
    if new.conversation_id <> old.conversation_id or new.author_id <> old.author_id
       or new.organization_id is distinct from old.organization_id or new.created_at <> old.created_at
       or new.deleted_at is distinct from old.deleted_at or new.deleted_by is distinct from old.deleted_by then
      raise exception 'only the message body can be edited' using errcode = '42501';
    end if;
    if old.deleted_at is not null then
      raise exception 'deleted messages cannot be edited' using errcode = '42501';
    end if;
  end if;
  if new.body <> old.body then
    new.edited_at := now();
  end if;
  return new;
end;
$$;

alter policy "message reports: members report" on public.message_reports
  with check (
    reporter_id = (select auth.uid()) and status = 'open'
    and exists (
      select 1 from public.messages m
      where m.id = message_id and m.organization_id is not distinct from message_reports.organization_id
        and public.is_conversation_member(m.conversation_id)
    )
  );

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

  select case chat_kind when 'tribe' then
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

-- Retire pilot enrollment without deleting existing memberships or content.
update public.organization_domains od
set auto_join = false
from public.organizations o
where o.id = od.organization_id and o.slug = 'transperfect'
  and od.domain = 'transperfect.com' and od.auto_join;

insert into public.tribes (name, slug)
values ('Pikado', 'pikado'), ('Pauza', 'pauza'), ('Hrana', 'hrana'), ('Stoni tenis', 'stoni-tenis')
on conflict (slug) where organization_id is null do nothing;

-- Recreate missing profiles if a hosted reset preserved Supabase Auth accounts.
insert into public.profiles (id, display_name, locale)
select id,
  coalesce(nullif(left(raw_user_meta_data ->> 'display_name', 80), ''),
    nullif(left(split_part(coalesce(email, ''), '@', 1), 80), ''), 'User'),
  case when raw_user_meta_data ->> 'locale' = 'sr-Latn' then 'sr-Latn' else 'en' end
from auth.users u
where not exists (select 1 from public.profiles p where p.id = u.id)
on conflict (id) do nothing;
