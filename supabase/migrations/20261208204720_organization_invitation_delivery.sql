-- Only the mail dispatcher may look up an Auth account by invitation.
create function public.notify_existing_invitee(p_token text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  inv public.invitations;
  recipient uuid;
  org_name text;
begin
  select * into strict inv from public.invitations
  where token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex')
    and accepted_at is null and expires_at > now() for update;
  select id into recipient from auth.users
    where lower(email) = inv.email and email_confirmed_at is not null;
  if recipient is null then return false; end if;
  select name into strict org_name from public.organizations where id = inv.organization_id;
  if not exists (select 1 from public.notifications where user_id = recipient
    and type = 'organization_invitation' and payload->>'invite_token' = p_token) then
    insert into public.notifications(user_id, organization_id, type, payload)
    values (recipient, inv.organization_id, 'organization_invitation',
      jsonb_build_object('invite_token', p_token, 'subject_name', org_name));
  end if;
  return true;
end;
$$;
revoke all on function public.notify_existing_invitee(text) from public, anon, authenticated;
grant execute on function public.notify_existing_invitee(text) to service_role;
