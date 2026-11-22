alter table public.conversation_members add column last_delivered_at timestamptz;

create function public.acknowledge_chat_delivery(p_messages uuid[])
returns void
language sql
security definer
set search_path = ''
as $$
  update public.conversation_members as member
  set last_delivered_at = received.through
  from (
    select conversation_id, max(created_at) as through
    from public.messages
    where id = any(p_messages)
    group by conversation_id
  ) as received
  where member.conversation_id = received.conversation_id
    and member.user_id = (select auth.uid())
    and (member.last_delivered_at is null or member.last_delivered_at < received.through)
    and (member.last_read_at is null or member.last_read_at < received.through);
$$;

revoke all on function public.acknowledge_chat_delivery(uuid[]) from public, anon;
grant execute on function public.acknowledge_chat_delivery(uuid[]) to authenticated;
