alter table public.messages
  add column attachment_name text,
  add column attachment_type text,
  add column link_preview jsonb,
  add constraint messages_attachment_details check (
    (attachment_name is null and attachment_type is null) or
    (attachment_name is not null and attachment_type is not null
      and char_length(attachment_name) between 1 and 200
      and attachment_type in ('image/jpeg', 'application/pdf', 'application/msword',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'text/plain'))
  ),
  add constraint messages_link_preview_size check (
    link_preview is null or (jsonb_typeof(link_preview) = 'object' and octet_length(link_preview::text) <= 4096)
  );

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('chat-attachments', 'chat-attachments', false, 5242880, array[
  'image/jpeg', 'application/pdf', 'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'text/plain'
]);

-- Object keys use author/conversation/message IDs. Published files follow message visibility.
create policy "chat attachments: members read" on storage.objects
  for select to authenticated using (
    bucket_id = 'chat-attachments' and exists (
      select 1 from public.messages m
      where m.id = case when storage.filename(name) ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
        then storage.filename(name)::uuid end
        and name = concat_ws('/', m.author_id, m.conversation_id, m.id)
        and m.attachment_name is not null and m.deleted_at is null
    )
  );

create policy "chat attachments: members upload" on storage.objects
  for insert to authenticated with check (
    bucket_id = 'chat-attachments'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and cardinality(storage.foldername(name)) = 2
    and storage.filename(name) ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
    and public.is_conversation_member(
      case when (storage.foldername(name))[2] ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
        then ((storage.foldername(name))[2])::uuid end
    )
    and not exists (
      select 1 from public.messages m where m.id = case when storage.filename(name) ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
        then storage.filename(name)::uuid end
    )
  );

-- An uploader can discard a staged object if inserting the message fails.
create policy "chat attachments: authors see staged uploads" on storage.objects
  for select to authenticated using (
    bucket_id = 'chat-attachments'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and public.is_conversation_member(
      case when (storage.foldername(name))[2] ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
        then ((storage.foldername(name))[2])::uuid end
    )
    and not exists (
      select 1 from public.messages m where m.id = case when storage.filename(name) ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
        then storage.filename(name)::uuid end
    )
  );

create policy "chat attachments: authors discard staged uploads" on storage.objects
  for delete to authenticated using (
    bucket_id = 'chat-attachments'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and public.is_conversation_member(
      case when (storage.foldername(name))[2] ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
        then ((storage.foldername(name))[2])::uuid end
    )
    and not exists (
      select 1 from public.messages m where m.id = case when storage.filename(name) ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
        then storage.filename(name)::uuid end
    )
  );

-- Lock attachment identity while allowing caption and preview edits.
create function private.prevent_message_attachment_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.id is distinct from old.id
     or new.attachment_name is distinct from old.attachment_name
     or new.attachment_type is distinct from old.attachment_type then
    raise exception 'message attachment cannot be changed' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger message_attachment_immutable
  before update on public.messages
  for each row execute function private.prevent_message_attachment_change();
