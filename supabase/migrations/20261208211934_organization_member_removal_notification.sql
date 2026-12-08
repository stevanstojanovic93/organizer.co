create or replace function public.remove_member(p_org uuid, p_user uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := private.require_user();
  target_role public.org_role;
begin
  select role into target_role from public.organization_members where organization_id = p_org and user_id = p_user;
  if target_role is null then
    perform private.deny('not a member');
  end if;
  if p_user <> uid then
    if not public.is_org_admin(p_org) then
      perform private.deny('only admins can remove members');
    end if;
    if target_role in ('owner', 'admin') and not public.has_org_role(p_org, array['owner']::public.org_role[]) then
      perform private.deny('only owners can remove owners and admins');
    end if;
  end if;
  if target_role = 'owner' and (
    select count(*) from public.organization_members where organization_id = p_org and role = 'owner' and status = 'active'
  ) <= 1 then
    perform private.deny('transfer ownership before leaving');
  end if;

  perform private.handover_tribes(p_org, p_user);
  perform private.cleanup_departing_member(p_org, p_user);
  delete from public.tribe_members tm using public.tribes t
   where tm.tribe_id = t.id and t.organization_id = p_org and tm.user_id = p_user;
  delete from public.organization_members where organization_id = p_org and user_id = p_user;
  if found and p_user <> uid then
    insert into public.notifications (user_id, organization_id, type, payload)
    select p_user, o.id, 'organization_member_removed', jsonb_build_object('subject_name', o.name)
    from public.organizations o where o.id = p_org;
  end if;
  perform private.audit(p_org, case when p_user = uid then 'member.left' else 'member.removed' end, 'user', p_user,
    jsonb_build_object('role', target_role), null);
end;
$$;
