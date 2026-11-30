create type public.organization_category as enum (
  'sports', 'food', 'technology', 'business', 'education', 'arts',
  'games', 'wellness', 'outdoors', 'community', 'other'
);

alter table public.organizations add column category public.organization_category;

drop function public.create_organization(text, text);
drop function public.organization_directory(uuid);
drop function public.organization_action(uuid,text,uuid,text,text,boolean,text,text);

create function public.create_organization(p_name text, p_slug text, p_category public.organization_category default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := private.require_user();
  org uuid;
begin
  insert into public.organizations (name, slug, created_by, category) values (p_name, p_slug, uid, p_category) returning id into org;
  insert into public.organization_members (organization_id, user_id, role, status) values (org, uid, 'owner', 'active');
  perform private.audit(org, 'organization.created', 'organization', org, null, jsonb_build_object('name', p_name, 'slug', p_slug));
  return org;
end;
$$;

create function public.organization_directory(p_org uuid default null)
returns table (
  id uuid, name text, description text, logo_path text, is_listed boolean,
  member_count integer, online_count integer, group_count integer,
  my_role public.org_role, my_status public.member_status, category public.organization_category
)
language sql stable security definer set search_path = '' as $$
  select o.id, o.name, o.description, o.logo_path, o.is_listed,
    counts.members, counts.online,
    (select count(*)::integer from public.tribes t where t.organization_id = o.id
      and t.status = 'active' and (t.is_listed or public.can_view_tribe(t.id))),
    me.role, me.status, o.category
  from public.organizations o
  left join public.organization_members me on me.organization_id = o.id and me.user_id = (select auth.uid())
  cross join lateral (
    select count(*)::integer as members,
      count(*) filter (where p.seen_at > now() - interval '90 seconds')::integer as online
    from public.organization_members m left join private.organization_presence p on p.user_id = m.user_id
    where m.organization_id = o.id and m.status = 'active'
  ) counts
  where (select auth.uid()) is not null and o.deleted_at is null
    and (o.is_listed or me.status in ('active', 'pending'))
    and (p_org is null or o.id = p_org)
  order by o.name, o.id;
$$;

create function public.organization_action(
  p_org uuid, p_action text, p_successor uuid default null,
  p_name text default null, p_description text default null,
  p_listed boolean default null, p_reason text default null,
  p_logo_path text default null,
  p_category public.organization_category default null, p_update_category boolean default false
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_user();
  org public.organizations%rowtype;
begin
  select * into org from public.organizations where id = p_org and deleted_at is null for no key update;
  if not found then perform private.deny('organization unavailable'); end if;

  case p_action
    when 'join' then
      if not org.is_listed then perform private.deny('organization unavailable'); end if;
      insert into public.organization_members (organization_id, user_id, role, status)
      values (p_org, uid, 'member', 'pending') on conflict do nothing;
    when 'leave' then
      perform public.remove_member(p_org, uid);
    when 'edit' then
      if not public.has_org_role(p_org, array['owner']::public.org_role[]) then
        perform private.deny('only owners can edit the organization');
      end if;
      update public.organizations set logo_path = p_logo_path, name = trim(p_name), description = nullif(trim(p_description), ''),
        is_listed = p_listed,
        category = case when p_update_category then p_category else org.category end
        where id = p_org;
    when 'transfer' then
      if not public.has_org_role(p_org, array['owner']::public.org_role[]) or p_successor is null
        or p_successor = uid then perform private.deny('select another active member'); end if;
      update public.organization_members set role = 'owner'
        where organization_id = p_org and user_id = p_successor and status = 'active';
      if not found then perform private.deny('select another active member'); end if;
      perform public.remove_member(p_org, uid);
      perform private.notify(p_successor, p_org, 'organization_ownership_transferred',
        jsonb_build_object('organization_id', p_org, 'subject_name', org.name));
      perform private.audit(p_org, 'member.ownership_transferred', 'user', p_successor, null, null);
    when 'report' then
      if not org.is_listed and not public.is_active_member(p_org) then
        perform private.deny('organization unavailable');
      end if;
      insert into public.reports (organization_id, subject_type, subject_id, reporter_id, reason)
      values (p_org, 'organization', p_org, uid, trim(p_reason)) on conflict do nothing;
    else
      perform private.deny('invalid organization action');
  end case;
end;
$$;

revoke execute on function public.create_organization(text,text,public.organization_category),
  public.organization_directory(uuid),
  public.organization_action(uuid,text,uuid,text,text,boolean,text,text,public.organization_category,boolean)
  from public, anon;
grant execute on function public.create_organization(text,text,public.organization_category),
  public.organization_directory(uuid),
  public.organization_action(uuid,text,uuid,text,text,boolean,text,text,public.organization_category,boolean)
  to authenticated;
