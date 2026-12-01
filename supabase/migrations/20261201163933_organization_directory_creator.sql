drop function public.organization_directory(uuid);

create function public.organization_directory(p_org uuid default null)
returns table (
  id uuid, name text, description text, logo_path text, is_listed boolean,
  member_count integer, online_count integer, group_count integer,
  my_role public.org_role, my_status public.member_status, category public.organization_category,
  created_by_me boolean
)
language sql stable security definer set search_path = '' as $$
  select o.id, o.name, o.description, o.logo_path, o.is_listed,
    counts.members, counts.online,
    (select count(*)::integer from public.tribes t where t.organization_id = o.id
      and t.status = 'active' and (t.is_listed or public.can_view_tribe(t.id))),
    me.role, me.status, o.category, coalesce(o.created_by = (select auth.uid()), false)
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

revoke execute on function public.organization_directory(uuid) from public, anon;
grant execute on function public.organization_directory(uuid) to authenticated;
