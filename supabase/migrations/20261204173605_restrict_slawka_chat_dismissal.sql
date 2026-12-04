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

  if exists (
    select 1 from public.conversations c
    join private.slawka s on s.org = c.organization_id
    where c.id = p_conversation and c.kind = 'organization'
      and not exists (
        select 1 from public.organization_members m
        where m.organization_id = s.org and m.user_id = uid
          and m.status = 'active' and m.role = 'owner'
      )
  ) then
    perform private.deny('only the studio owner can dismiss the SLAWKA channel');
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
-- Restore this channel for members who previously dismissed it.
update public.conversation_members cm
set dismissed_through = null
from public.conversations c join private.slawka s on s.org = c.organization_id
where cm.conversation_id = c.id and c.kind = 'organization' and cm.dismissed_through is not null
  and not exists (
    select 1 from public.organization_members m
    where m.organization_id = s.org and m.user_id = cm.user_id
      and m.status = 'active' and m.role = 'owner'
  );
