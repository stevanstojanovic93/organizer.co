-- Local databases may already contain the status schema from manual testing.
do $$
begin
  if to_regtype('public.building_issue_status') is null then
    create type public.building_issue_status as enum ('todo', 'in_progress', 'resolved', 'blocked');
  elsif (
    select array_agg(e.enumlabel::text order by e.enumsortorder)
    from pg_catalog.pg_enum e
    where e.enumtypid = 'public.building_issue_status'::regtype
  ) is distinct from array['todo', 'in_progress', 'resolved', 'blocked'] then
    raise exception 'Existing public.building_issue_status has unexpected enum values';
  end if;
end;
$$;

alter table public.building_issues
  add column if not exists status public.building_issue_status not null default 'todo',
  add column if not exists blocking_reason text;

update public.building_issues
set status = 'resolved'
where resolved_at is not null and status <> 'resolved';

alter table public.building_issues
  drop constraint if exists building_issue_status_resolved_at_check,
  drop constraint if exists building_issue_blocking_reason_check;

alter table public.building_issues
  add constraint building_issue_status_resolved_at_check
    check ((status = 'resolved') = (resolved_at is not null)),
  add constraint building_issue_blocking_reason_check check (
    (status = 'blocked' and blocking_reason is not null
      and blocking_reason ~ '[^[:space:]]' and char_length(blocking_reason) <= 4000)
    or (status <> 'blocked' and blocking_reason is null)
  );

grant select (status) on public.building_issues to authenticated;
revoke update (resolved_at) on public.building_issues from authenticated;
drop policy if exists "active building admins resolve issues" on public.building_issues;

create or replace function public.get_building_issue_blocking_reason(p_issue uuid)
returns text
language sql stable security definer set search_path = ''
as $$
  select i.blocking_reason from public.building_issues i
  where i.id = p_issue and exists (
    select 1 from public.organization_members m
    where m.organization_id = i.organization_id and m.user_id = (select auth.uid())
      and m.status = 'active' and m.role = 'owner'
  );
$$;

create or replace function public.set_building_issue_status(
  p_issue uuid,
  p_status public.building_issue_status,
  p_blocking_reason text default null
)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  update public.building_issues i
  set status = p_status,
      blocking_reason = case when p_status = 'blocked' then btrim(p_blocking_reason) end,
      resolved_at = case when p_status = 'resolved' then coalesce(i.resolved_at, now()) end
  where i.id = p_issue and exists (
    select 1 from public.organization_members m
    where m.organization_id = i.organization_id and m.user_id = (select auth.uid())
      and m.status = 'active' and m.role = 'owner'
  );

  if not found then
    raise exception 'Active building ownership required' using errcode = '42501';
  end if;
end;
$$;

revoke all on function public.get_building_issue_blocking_reason(uuid) from public, anon, authenticated;
revoke all on function public.set_building_issue_status(uuid, public.building_issue_status, text) from public, anon, authenticated;
grant execute on function public.get_building_issue_blocking_reason(uuid) to authenticated;
grant execute on function public.set_building_issue_status(uuid, public.building_issue_status, text) to authenticated;

notify pgrst, 'reload schema';
