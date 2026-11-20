-- Private activities (visibility = 'invite').
--
-- Product rules (docs/user-roles-and-flows.md, "Private activities"):
-- - Only hosts, invited people and people who already have a participation see a
--   private activity. Org moderators see it only while it has an open report.
-- - Hosts invite any active member of the organization.
-- - Invited people can invite further colleagues.
-- - Invitees are notified.

-- Visibility ------------------------------------------------------------------------
create or replace function public.can_view_activity(activity uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.activities a
    where a.id = activity
      and a.deleted_at is null
      and public.is_active_member(a.organization_id)
      and (
        public.is_activity_host(a.id)
        or (a.status <> 'draft' and (
          a.visibility = 'organization'
          or (a.visibility = 'tribe' and public.is_tribe_member(a.tribe_id))
          or (a.visibility = 'invite' and exists (
            select 1 from public.activity_invites i where i.activity_id = a.id and i.user_id = (select auth.uid())
          ))
          or exists (select 1 from public.participations p where p.activity_id = a.id and p.user_id = (select auth.uid()))
        ))
        or (public.is_org_moderator(a.organization_id) and (
          a.visibility <> 'invite'
          or exists (
            select 1 from public.reports r
            where r.subject_type = 'activity' and r.subject_id = a.id and r.status = 'open'
          )
        ))
      )
  );
$$;

-- Invites ---------------------------------------------------------------------------
-- True when the current user is a host of the activity or is invited to it.
create or replace function public.can_invite_to_activity(activity uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.activities a
    where a.id = activity
      and a.deleted_at is null
      and a.status not in ('cancelled', 'completed')
      and public.is_active_member(a.organization_id)
      and (
        public.is_activity_host(a.id)
        or exists (select 1 from public.activity_invites i where i.activity_id = a.id and i.user_id = (select auth.uid()))
      )
  );
$$;

drop policy "invites: host and invitee read" on public.activity_invites;
drop policy "invites: hosts invite colleagues" on public.activity_invites;
drop policy "invites: hosts revoke" on public.activity_invites;

-- Everyone who can see the activity sees who is invited (needed to avoid double invites).
create policy "invites: visible with the activity" on public.activity_invites
  for select to authenticated
  using (user_id = (select auth.uid()) or public.can_view_activity(activity_id));

create policy "invites: hosts and invitees invite colleagues" on public.activity_invites
  for insert to authenticated
  with check (
    invited_by = (select auth.uid())
    and public.can_invite_to_activity(activity_id)
    and exists (
      select 1 from public.activities a
      join public.organization_members m on m.organization_id = a.organization_id
      where a.id = activity_id and m.user_id = activity_invites.user_id and m.status = 'active'
    )
  );

-- Hosts revoke any invite; everyone else only the invites they sent.
create policy "invites: hosts or the inviter revoke" on public.activity_invites
  for delete to authenticated
  using (public.is_activity_host(activity_id) or invited_by = (select auth.uid()));

-- Invite many colleagues at once (the checkbox list in the app). Skips people who are
-- already invited, returns how many new invites were created.
create or replace function public.invite_to_activity(p_activity uuid, p_users uuid[])
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := private.require_user();
  org uuid;
  n integer;
begin
  if not public.can_invite_to_activity(p_activity) then
    perform private.deny('only hosts and invited people can invite');
  end if;
  select organization_id into org from public.activities where id = p_activity;

  if exists (
    select 1 from unnest(p_users) as u (id)
    where not exists (
      select 1 from public.organization_members m
      where m.organization_id = org and m.user_id = u.id and m.status = 'active'
    )
  ) then
    perform private.deny('everyone invited must be an active member of the organization');
  end if;

  insert into public.activity_invites (activity_id, user_id, invited_by)
  select distinct p_activity, u.id, uid
  from unnest(p_users) as u (id)
  where u.id <> uid
  on conflict (activity_id, user_id) do nothing;
  get diagnostics n = row_count;
  return n;
end;
$$;

-- Notify each new invitee.
create or replace function private.on_activity_invite_created()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  org uuid;
begin
  select organization_id into org from public.activities where id = new.activity_id;
  perform private.notify(new.user_id, org, 'activity_invited',
    jsonb_build_object('activity_id', new.activity_id, 'invited_by', new.invited_by));
  return new;
end;
$$;

create trigger activity_invites_after_insert
  after insert on public.activity_invites
  for each row execute function private.on_activity_invite_created();

revoke execute on function public.invite_to_activity(uuid, uuid[]) from public, anon;
grant execute on function public.invite_to_activity(uuid, uuid[]) to authenticated;
revoke execute on function public.can_invite_to_activity(uuid) from public, anon;
grant execute on function public.can_invite_to_activity(uuid) to authenticated;
