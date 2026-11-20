-- 1. Tribe leaders and moderators add colleagues directly. Fixes the gap where a tribe
--    with join policy 'invite' could not get any members.
-- 2. Moderators handle reported chat messages (dismiss or mark actioned); before, only
--    deleting the message closed its reports.

create or replace function public.add_tribe_members(p_tribe uuid, p_users uuid[])
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := private.require_user();
  org uuid;
  u uuid;
  n integer := 0;
begin
  if not public.has_tribe_role(p_tribe, array['leader', 'moderator']::public.tribe_role[]) then
    perform private.deny('only the leader or moderators can add members');
  end if;
  select organization_id into org from public.tribes where id = p_tribe and status = 'active';
  if org is null then
    perform private.deny('tribe not found');
  end if;
  if exists (
    select 1 from unnest(p_users) as x (id)
    where not exists (
      select 1 from public.organization_members m where m.organization_id = org and m.user_id = x.id and m.status = 'active'
    )
  ) then
    perform private.deny('everyone added must be an active member of the organization');
  end if;

  foreach u in array (select array_agg(distinct x) from unnest(p_users) as x where x <> uid) loop
    insert into public.tribe_members (tribe_id, user_id, organization_id, role, status, decided_by, decided_at)
    values (p_tribe, u, org, 'member', 'active', uid, now())
    on conflict (tribe_id, user_id) do update
      set status = 'active', decided_by = uid, decided_at = now()
      where public.tribe_members.status <> 'active';
    if found then
      n := n + 1;
      perform private.notify(u, org, 'tribe_added', jsonb_build_object('tribe_id', p_tribe));
    end if;
  end loop;

  perform private.audit(org, 'tribe.members_added', 'tribe', p_tribe, null, jsonb_build_object('count', n));
  return n;
end;
$$;

create or replace function public.handle_message_report(p_report uuid, p_status public.report_status)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := private.require_user();
  org uuid;
begin
  if p_status = 'open' then
    perform private.deny('choose actioned or dismissed');
  end if;
  select organization_id into org from public.message_reports where id = p_report;
  if org is null or not public.is_org_moderator(org) then
    perform private.deny('only moderators handle reports');
  end if;
  update public.message_reports set status = p_status, handled_by = uid, handled_at = now() where id = p_report;
  perform private.audit(org, 'message_report.handled', 'message_report', p_report, null, jsonb_build_object('status', p_status));
end;
$$;

revoke execute on function public.add_tribe_members(uuid, uuid[]) from public, anon;
grant execute on function public.add_tribe_members(uuid, uuid[]) to authenticated;
revoke execute on function public.handle_message_report(uuid, public.report_status) from public, anon;
grant execute on function public.handle_message_report(uuid, public.report_status) to authenticated;
