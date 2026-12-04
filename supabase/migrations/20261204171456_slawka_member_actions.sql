alter type public.conversation_kind add value 'studio_direct';

create table private.studio_direct_threads (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references private.studio_clients on delete cascade,
  owner_id uuid not null references auth.users on delete cascade,
  unique (client_id, owner_id)
);
alter table private.studio_direct_threads enable row level security;
revoke all on private.studio_direct_threads from public, anon, authenticated;

create function public.studio_member_action(p_org uuid, p_client uuid, p_action text)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  client uuid;
  conversation uuid;
  thread uuid;
begin
  perform 1 from public.organizations where id = p_org and deleted_at is null for update;
  if not found or not exists (
    select 1 from public.organization_members where organization_id = p_org
      and user_id = auth.uid() and status = 'active' and role = 'owner'
  ) then perform private.deny('studio owner required'); end if;

  select account into strict client from private.studio_clients
    where org = p_org and id = p_client for update;
  if p_action = 'delete' then
    delete from public.invitations where id = (
      select invitation from private.studio_clients where id = p_client
    ) and accepted_at is null;
    delete from public.conversations where kind::text = 'studio_direct' and subject_id in (select id from private.studio_direct_threads where client_id = p_client);
    delete from private.studio_clients where id = p_client;
    return null;
  end if;
  if p_action is distinct from 'chat' or client is null or client = auth.uid() or not exists (
    select 1 from public.organization_members where organization_id = p_org
      and user_id = client and status = 'active'
  ) then perform private.deny('studio chat unavailable'); end if;

  insert into private.studio_direct_threads (client_id, owner_id)
    values (p_client, auth.uid())
    on conflict (client_id, owner_id) do update set owner_id = excluded.owner_id
    returning id into thread;
  insert into public.conversations (organization_id, kind, subject_id)
    values (p_org, 'studio_direct', thread)
    on conflict (kind, subject_id) do update set subject_id = excluded.subject_id
    returning id into conversation;
  delete from public.conversation_members where conversation_id = conversation
    and user_id not in (auth.uid(), client);
  insert into public.conversation_members (conversation_id, user_id)
    values (conversation, auth.uid()), (conversation, client) on conflict do nothing;
  return thread;
end;
$$;

create function public.studio_chat_titles(p_clients uuid[])
returns table (id uuid, title text)
language sql stable security definer set search_path = ''
as $$
  select d.id, case when sc.account = auth.uid() then 'SLAWKA' else sc.name end
  from private.studio_direct_threads d
  join private.studio_clients sc on sc.id = d.client_id
  join public.conversations c on c.subject_id = d.id
  where d.id = any(p_clients) and c.kind::text = 'studio_direct'
    and public.is_conversation_member(c.id)
$$;

create function private.revoke_studio_chat_membership() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  delete from public.conversation_members cm using public.conversations c, private.studio_direct_threads d, private.studio_clients sc
  where c.id = cm.conversation_id and c.kind::text = 'studio_direct'
    and d.id = c.subject_id and sc.id = d.client_id and c.organization_id = old.organization_id and cm.user_id = old.user_id
    and not exists (
      select 1 from public.organization_members m where m.organization_id = c.organization_id
        and m.user_id = cm.user_id and m.status = 'active'
        and ((m.user_id = d.owner_id and m.role = 'owner') or m.user_id = sc.account)
    );
  return null;
end;
$$;
create trigger revoke_studio_chat_membership after update of status, role or delete on public.organization_members
  for each row execute function private.revoke_studio_chat_membership();

revoke execute on function private.revoke_studio_chat_membership() from public, anon, authenticated;
revoke execute on function public.studio_member_action(uuid, uuid, text), public.studio_chat_titles(uuid[]) from public, anon;
grant execute on function public.studio_member_action(uuid, uuid, text), public.studio_chat_titles(uuid[]) to authenticated;

create function private.create_studio_channel() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.conversations (organization_id, kind, subject_id)
  values (new.org, 'organization', new.org)
  on conflict (kind, subject_id) do nothing;
  return null;
end;
$$;
revoke execute on function private.create_studio_channel() from public, anon, authenticated;
create trigger create_studio_channel after insert on private.slawka
  for each row execute function private.create_studio_channel();

insert into public.conversations (organization_id, kind, subject_id)
select org, 'organization', org from private.slawka
on conflict (kind, subject_id) do nothing;
insert into public.conversation_members (conversation_id, user_id)
select c.id, m.user_id from public.conversations c
join private.slawka s on s.org = c.subject_id
join public.organization_members m on m.organization_id = s.org
where c.kind = 'organization' and m.status = 'active'
on conflict do nothing;
