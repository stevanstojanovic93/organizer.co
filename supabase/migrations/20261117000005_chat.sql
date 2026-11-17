-- Chat: one conversation per tribe and per activity. Membership follows the subject:
-- active tribe members, and the hosts and "going" participants of an activity.

create table public.conversations (
  id uuid primary key default public.uuid_generate_v7(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  kind public.conversation_kind not null,
  subject_id uuid not null,
  last_message_at timestamptz,
  created_at timestamptz not null default now(),
  unique (kind, subject_id)
);

create table public.conversation_members (
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  muted_until timestamptz,
  last_read_at timestamptz,
  joined_at timestamptz not null default now(),
  primary key (conversation_id, user_id)
);

create index conversation_members_user_idx on public.conversation_members (user_id);

create table public.messages (
  id uuid primary key default public.uuid_generate_v7(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  author_id uuid not null references auth.users (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 4000),
  reply_to_id uuid references public.messages (id) on delete set null,
  edited_at timestamptz,
  deleted_at timestamptz,
  deleted_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

create index messages_conversation_idx on public.messages (conversation_id, created_at desc);

create table public.message_reports (
  id uuid primary key default public.uuid_generate_v7(),
  message_id uuid not null references public.messages (id) on delete cascade,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  reporter_id uuid not null references auth.users (id) on delete cascade,
  reason text not null check (char_length(reason) between 1 and 500),
  status public.report_status not null default 'open',
  handled_by uuid references auth.users (id) on delete set null,
  handled_at timestamptz,
  created_at timestamptz not null default now(),
  unique (message_id, reporter_id)
);

-- Helpers ---------------------------------------------------------------------

create or replace function public.is_conversation_member(conversation uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.conversation_members cm
    where cm.conversation_id = conversation and cm.user_id = (select auth.uid())
  );
$$;

create or replace function private.set_conversation_member(conv_kind public.conversation_kind, subject uuid, member uuid, active boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  conv uuid;
begin
  select id into conv from public.conversations where kind = conv_kind and subject_id = subject;
  if conv is null then
    return;
  end if;
  if active then
    insert into public.conversation_members (conversation_id, user_id) values (conv, member) on conflict do nothing;
  else
    delete from public.conversation_members where conversation_id = conv and user_id = member;
  end if;
end;
$$;

-- Conversations are created with their tribe / activity, seeded with current members.
create or replace function private.create_tribe_conversation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  conv uuid;
begin
  insert into public.conversations (organization_id, kind, subject_id)
  values (new.organization_id, 'tribe', new.id)
  returning id into conv;
  insert into public.conversation_members (conversation_id, user_id)
  select conv, tm.user_id from public.tribe_members tm where tm.tribe_id = new.id and tm.status = 'active'
  on conflict do nothing;
  return new;
end;
$$;

create trigger tribes_create_conversation
  after insert on public.tribes
  for each row execute function private.create_tribe_conversation();

create or replace function private.create_activity_conversation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  conv uuid;
begin
  insert into public.conversations (organization_id, kind, subject_id)
  values (new.organization_id, 'activity', new.id)
  returning id into conv;
  insert into public.conversation_members (conversation_id, user_id)
  select conv, h.user_id from public.activity_hosts h where h.activity_id = new.id
  union
  select conv, p.user_id from public.participations p where p.activity_id = new.id and p.status = 'going'
  on conflict do nothing;
  return new;
end;
$$;

create trigger activities_create_conversation
  after insert on public.activities
  for each row execute function private.create_activity_conversation();

-- Conversations have no foreign key to their subject (it can be a tribe or an activity),
-- so they are removed explicitly when the subject is deleted.
create or replace function private.delete_subject_conversation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.conversations
   where subject_id = old.id
     and kind = case tg_table_name when 'tribes' then 'tribe' else 'activity' end::public.conversation_kind;
  return old;
end;
$$;

create trigger tribes_delete_conversation
  after delete on public.tribes
  for each row execute function private.delete_subject_conversation();

create trigger activities_delete_conversation
  after delete on public.activities
  for each row execute function private.delete_subject_conversation();

create or replace function private.sync_tribe_conversation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    perform private.set_conversation_member('tribe', old.tribe_id, old.user_id, false);
    return old;
  end if;
  perform private.set_conversation_member('tribe', new.tribe_id, new.user_id, new.status = 'active');
  return new;
end;
$$;

create trigger tribe_members_sync_conversation
  after insert or update of status or delete on public.tribe_members
  for each row execute function private.sync_tribe_conversation();

create or replace function private.sync_activity_conversation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  is_host boolean;
begin
  if tg_op = 'DELETE' then
    select exists (select 1 from public.activity_hosts where activity_id = old.activity_id and user_id = old.user_id) into is_host;
    perform private.set_conversation_member('activity', old.activity_id, old.user_id, is_host);
    return old;
  end if;
  select exists (select 1 from public.activity_hosts where activity_id = new.activity_id and user_id = new.user_id) into is_host;
  perform private.set_conversation_member('activity', new.activity_id, new.user_id, is_host or new.status = 'going');
  return new;
end;
$$;

create trigger participations_sync_conversation
  after insert or update of status or delete on public.participations
  for each row execute function private.sync_activity_conversation();

create or replace function private.sync_host_conversation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    perform private.set_conversation_member('activity', old.activity_id, old.user_id,
      exists (select 1 from public.participations where activity_id = old.activity_id and user_id = old.user_id and status = 'going'));
    return old;
  end if;
  perform private.set_conversation_member('activity', new.activity_id, new.user_id, true);
  return new;
end;
$$;

create trigger activity_hosts_sync_conversation
  after insert or delete on public.activity_hosts
  for each row execute function private.sync_host_conversation();

-- Messages: authors may only edit the body; organization comes from the conversation;
-- simple flood protection (max 20 messages per author per minute).
create or replace function private.before_message_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  select c.organization_id into new.organization_id from public.conversations c where c.id = new.conversation_id;
  if (select count(*) from public.messages m
      where m.author_id = new.author_id and m.created_at > now() - interval '1 minute') >= 20 then
    raise exception 'rate limit: too many messages' using errcode = '54000';
  end if;
  new.edited_at := null;
  new.deleted_at := null;
  new.deleted_by := null;
  return new;
end;
$$;

create trigger messages_before_insert
  before insert on public.messages
  for each row execute function private.before_message_insert();

create or replace function private.before_message_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if coalesce(current_setting('app.system_change', true), '') <> 'on' then
    if new.conversation_id <> old.conversation_id or new.author_id <> old.author_id
       or new.organization_id <> old.organization_id or new.created_at <> old.created_at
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

create trigger messages_before_update
  before update on public.messages
  for each row execute function private.before_message_update();

create or replace function private.after_message_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.conversations set last_message_at = new.created_at where id = new.conversation_id;
  return new;
end;
$$;

create trigger messages_after_insert
  after insert on public.messages
  for each row execute function private.after_message_insert();
