-- Direct additions send tribe_added to each new member. They are not ordinary joins.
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
  previous_add_mode text := coalesce(current_setting('app.adding_tribe_members', true), '');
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

  perform set_config('app.adding_tribe_members', 'on', true);
  for u in select distinct x from unnest(p_users) as x where x <> uid loop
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

  perform set_config('app.adding_tribe_members', previous_add_mode, true);
  perform private.audit(org, 'tribe.members_added', 'tribe', p_tribe, null, jsonb_build_object('count', n));
  return n;
end;
$$;

drop trigger notify_tribe_membership on public.tribe_members;
create trigger notify_tribe_membership
  after insert or update of status on public.tribe_members
  for each row when (
    new.status in ('requested', 'active')
    and current_setting('app.adding_tribe_members', true) is distinct from 'on'
  )
  execute function private.notify_tribe_membership();

create function public.create_tribe_with_members(p_group jsonb, p_members uuid[])
returns uuid
language plpgsql security invoker set search_path = ''
as $$
declare
  creator uuid := auth.uid();
  group_id uuid := gen_random_uuid();
  group_data public.tribes := jsonb_populate_record(null::public.tribes, p_group);
begin
  if cardinality(p_members) > 0 and group_data.join_policy is distinct from 'invite' then
    raise exception 'Initial members are only supported for invite-only groups' using errcode = '22023';
  end if;

  insert into public.tribes (id, organization_id, name, slug, description, join_policy, is_listed, cover_path, leader_id)
  values (group_id, group_data.organization_id, group_data.name, group_data.slug, group_data.description,
    group_data.join_policy, group_data.is_listed, group_data.cover_path, creator);

  p_members := array_remove(p_members, creator);
  if cardinality(p_members) > 0 then
    perform public.add_tribe_members(group_id, p_members);
  end if;

  return group_id;
end;
$$;

revoke execute on function public.create_tribe_with_members(jsonb, uuid[]) from public, anon;
grant execute on function public.create_tribe_with_members(jsonb, uuid[]) to authenticated;
