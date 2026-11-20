-- Track foreground viewers separately so closing one device does not end another's view.
create table private.chat_views (
  conversation_id uuid not null,
  user_id uuid not null,
  view_id uuid not null,
  expires_at timestamptz not null,
  primary key (conversation_id, user_id, view_id),
  foreign key (conversation_id, user_id)
    references public.conversation_members (conversation_id, user_id) on delete cascade
);
alter table private.chat_views enable row level security;

select cron.schedule(
  'expire-chat-views',
  '*/15 * * * *',
  $$delete from private.chat_views where expires_at <= now();$$
);

create index notifications_unread_chat_idx
  on public.notifications (user_id, (payload ->> 'conversation_id'), created_at)
  where type = 'chat_message' and read_at is null;

drop policy "conversation members: update own read state" on public.conversation_members;
alter publication supabase_realtime add table public.conversation_members;

create or replace function public.set_chat_view(
  p_conversation uuid,
  p_view uuid,
  p_viewing boolean,
  p_message uuid default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := private.require_user();
  viewed_at timestamptz;
begin
  if not p_viewing then
    delete from private.chat_views
    where conversation_id = p_conversation and user_id = uid and view_id = p_view;
    return;
  end if;

  if not public.is_conversation_member(p_conversation) then
    perform private.deny('only chat members can mark messages as read');
  end if;

  insert into private.chat_views (conversation_id, user_id, view_id, expires_at)
  values (p_conversation, uid, p_view, now() + interval '60 seconds')
  on conflict (conversation_id, user_id, view_id) do update
    set expires_at = excluded.expires_at;

  if p_message is null then return; end if;
  select m.created_at into viewed_at
  from public.messages m
  where m.id = p_message and m.conversation_id = p_conversation;
  if not found then return; end if;

  update public.conversation_members
  set last_read_at = viewed_at
  where conversation_id = p_conversation and user_id = uid
    and (last_read_at is null or last_read_at < viewed_at);

  update public.notifications
  set read_at = now()
  where user_id = uid and type = 'chat_message' and read_at is null
    and payload ->> 'conversation_id' = p_conversation::text
    and created_at <= viewed_at;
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
  join public.organization_members om
    on om.organization_id = new.organization_id and om.user_id = cm.user_id and om.status = 'active'
  where cm.conversation_id = new.conversation_id and cm.user_id <> new.author_id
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

-- The chat action is author-only. Reported content is removed from the moderation queue.
create or replace function private.soft_delete_message(p_message uuid, p_actor uuid)
returns void
language plpgsql
set search_path = ''
as $$
begin
  perform set_config('app.system_change', 'on', true);
  update public.messages set body = '', deleted_at = now(), deleted_by = p_actor
  where id = p_message and deleted_at is null;
  perform set_config('app.system_change', '', true);
end;
$$;

create or replace function public.delete_message(p_message uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := private.require_user();
begin
  if not exists (
    select 1 from public.messages where id = p_message and author_id = uid
  ) then
    perform private.deny('only the author can delete this message');
  end if;
  perform private.soft_delete_message(p_message, uid);
end;
$$;

create or replace function public.remove_reported_message(p_message uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := private.require_user();
  message public.messages;
begin
  select * into message from public.messages where id = p_message for update;
  if not found or not public.is_org_moderator(message.organization_id) or not exists (
    select 1 from public.message_reports where message_id = p_message and status = 'open'
  ) then
    perform private.deny('only organization moderators can remove a reported message');
  end if;

  perform private.soft_delete_message(p_message, uid);
  update public.message_reports set status = 'actioned', handled_by = uid, handled_at = now()
  where message_id = p_message and status = 'open';
  perform private.audit(message.organization_id, 'message.deleted_by_moderator', 'message', p_message,
    jsonb_build_object('author_id', message.author_id), null);
end;
$$;

revoke execute on function public.set_chat_view(uuid, uuid, boolean, uuid) from public, anon;
revoke execute on function public.remove_reported_message(uuid) from public, anon;
grant execute on function public.set_chat_view(uuid, uuid, boolean, uuid) to authenticated;
grant execute on function public.remove_reported_message(uuid) to authenticated;
