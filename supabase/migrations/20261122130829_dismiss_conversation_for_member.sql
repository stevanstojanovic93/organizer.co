alter table public.conversation_members
  add column dismissed_through timestamptz;

create function public.dismiss_conversation(p_conversation uuid, p_through timestamptz)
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
end;
$$;

revoke execute on function public.dismiss_conversation(uuid, timestamptz) from public, anon;
grant execute on function public.dismiss_conversation(uuid, timestamptz) to authenticated;
