-- The signed-in user's own memberships with organization names, in every status.
-- Pending and suspended members cannot read the organizations table (RLS requires an
-- active membership), but they need the name to see "waiting for approval" or
-- "suspended" in the app.
create or replace function public.my_memberships()
returns table (organization_id uuid, name text, role public.org_role, status public.member_status, joined_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select o.id, o.name, m.role, m.status, m.joined_at
  from public.organization_members m
  join public.organizations o on o.id = m.organization_id
  where m.user_id = (select auth.uid()) and o.deleted_at is null
  order by m.joined_at;
$$;

revoke execute on function public.my_memberships() from public, anon;
grant execute on function public.my_memberships() to authenticated;
