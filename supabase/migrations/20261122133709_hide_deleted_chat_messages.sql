create table public.hidden_deleted_messages (
  user_id uuid not null references auth.users(id) on delete cascade,
  message_id uuid not null references public.messages(id) on delete cascade,
  primary key (user_id, message_id)
);

create index hidden_deleted_messages_message_idx on public.hidden_deleted_messages (message_id);

alter table public.hidden_deleted_messages enable row level security;
revoke all on public.hidden_deleted_messages from anon, authenticated;
grant select, insert on public.hidden_deleted_messages to authenticated;

create policy "hidden deleted messages: read own"
  on public.hidden_deleted_messages for select to authenticated
  using (user_id = (select auth.uid()));

create policy "hidden deleted messages: hide own view of deleted messages"
  on public.hidden_deleted_messages for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.messages m
      where m.id = message_id and m.deleted_at is not null
        and public.is_conversation_member(m.conversation_id)
    )
  );
