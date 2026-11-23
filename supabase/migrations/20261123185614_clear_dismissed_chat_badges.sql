create or replace function public.dismiss_conversation(p_conversation uuid, p_through timestamptz)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := private.require_user();
begin
  if not public.is_conversation_member(p_conversation) then
    perform private.deny('only chat members can dismiss a conversation');
  end if;

  update public.conversation_members cm
  set dismissed_through = coalesce(p_through, '-infinity'::timestamptz)
  where cm.user_id = uid and cm.conversation_id = p_conversation
    and (cm.dismissed_through is null or cm.dismissed_through < coalesce(p_through, '-infinity'::timestamptz));
  update public.notifications
  set read_at = now()
  where user_id = uid and type = 'chat_message' and read_at is null
    and payload ->> 'conversation_id' = p_conversation::text
    and created_at <= p_through;
end;
$$;

-- Clear badge entries for chats dismissed before the badges were introduced.
update public.notifications n
set read_at = now()
from public.conversation_members cm
where n.user_id = cm.user_id and n.type = 'chat_message' and n.read_at is null
  and n.payload ->> 'conversation_id' = cm.conversation_id::text
  and n.created_at <= cm.dismissed_through;
