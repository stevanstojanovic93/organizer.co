-- Row-level security. Every table in public has RLS enabled; anonymous users get nothing.
-- State changes that need several checks (joining, deciding requests, roles, cancelling,
-- moderation) have no write policy here and go through the RPC functions in the next
-- migration instead.

revoke all on all tables in schema public from anon;
revoke all on all functions in schema public from anon;
alter default privileges in schema public revoke all on tables from anon;
alter default privileges in schema public revoke all on functions from anon;

grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant execute on all functions in schema public to authenticated;

-- The audit log is append-only and written only by SECURITY DEFINER functions.
revoke insert, update, delete on public.audit_log from authenticated;

do $$
declare
  t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end;
$$;

-- profiles --------------------------------------------------------------------
create policy "profiles: read self and colleagues" on public.profiles
  for select to authenticated
  using (id = (select auth.uid()) or public.shares_org_with(id));
create policy "profiles: update self" on public.profiles
  for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- organizations ---------------------------------------------------------------
create policy "organizations: members read" on public.organizations
  for select to authenticated
  using (deleted_at is null and public.is_active_member(id));
create policy "organizations: admins update" on public.organizations
  for update to authenticated
  using (public.is_org_admin(id)) with check (public.is_org_admin(id));
-- Creation goes through create_organization(); deletion through support.

-- organization_domains ----------------------------------------------------------
create policy "domains: admins read" on public.organization_domains
  for select to authenticated using (public.is_org_admin(organization_id));
create policy "domains: admins add" on public.organization_domains
  for insert to authenticated with check (public.is_org_admin(organization_id) and verified_at is null);
create policy "domains: admins remove" on public.organization_domains
  for delete to authenticated using (public.is_org_admin(organization_id));
-- verified_at is set only by the verify-domain Edge Function (service role).

-- offices -----------------------------------------------------------------------
create policy "offices: members read" on public.offices
  for select to authenticated using (public.is_active_member(organization_id));
create policy "offices: admins insert" on public.offices
  for insert to authenticated with check (public.is_org_admin(organization_id));
create policy "offices: admins update" on public.offices
  for update to authenticated using (public.is_org_admin(organization_id)) with check (public.is_org_admin(organization_id));
create policy "offices: admins delete" on public.offices
  for delete to authenticated using (public.is_org_admin(organization_id));

-- organization_members ------------------------------------------------------------
create policy "members: read own memberships and colleagues" on public.organization_members
  for select to authenticated
  using (user_id = (select auth.uid()) or public.is_active_member(organization_id));
-- Role, status and profile changes go through set_member_role(), remove_member(),
-- update_my_membership() and the approvals RPCs.

-- invitations ---------------------------------------------------------------------
create policy "invitations: admins read" on public.invitations
  for select to authenticated using (public.is_org_admin(organization_id));
create policy "invitations: admins delete" on public.invitations
  for delete to authenticated using (public.is_org_admin(organization_id));
-- Created by create_invitation(), accepted by accept_invitation().

-- tribes --------------------------------------------------------------------------
create policy "tribes: visible to colleagues" on public.tribes
  for select to authenticated using (public.can_view_tribe(id));
create policy "tribes: any full member creates" on public.tribes
  for insert to authenticated
  with check (leader_id = (select auth.uid()) and public.is_full_member(organization_id) and status = 'active');
create policy "tribes: leader updates" on public.tribes
  for update to authenticated
  using (public.has_tribe_role(id, array['leader']::public.tribe_role[]))
  with check (public.has_tribe_role(id, array['leader']::public.tribe_role[]));

-- tribe_members -------------------------------------------------------------------
create policy "tribe members: visible with the tribe" on public.tribe_members
  for select to authenticated
  using (user_id = (select auth.uid()) or public.can_view_tribe(tribe_id));
-- Joining, deciding, roles and removal go through RPC functions.

-- activity_types ------------------------------------------------------------------
create policy "activity types: platform and own org" on public.activity_types
  for select to authenticated
  using (organization_id is null or public.is_active_member(organization_id));
create policy "activity types: admins create, members propose" on public.activity_types
  for insert to authenticated
  with check (
    organization_id is not null
    and created_by = (select auth.uid())
    and (
      public.is_org_admin(organization_id)
      or (public.is_full_member(organization_id) and status = 'pending')
    )
  );
create policy "activity types: admins update" on public.activity_types
  for update to authenticated
  using (organization_id is not null and public.is_org_admin(organization_id))
  with check (organization_id is not null and public.is_org_admin(organization_id));

-- activities ----------------------------------------------------------------------
create policy "activities: visible by scope" on public.activities
  for select to authenticated using (public.can_view_activity(id));
create policy "activities: any full member posts, no approval" on public.activities
  for insert to authenticated
  with check (
    host_id = (select auth.uid())
    and public.is_full_member(organization_id)
    and status in ('draft', 'published')
    and deleted_at is null
    and (tribe_id is null or public.is_tribe_member(tribe_id))
  );
create policy "activities: hosts edit" on public.activities
  for update to authenticated
  using (public.is_activity_host(id) and deleted_at is null)
  with check (public.is_activity_host(id) and (tribe_id is null or public.is_tribe_member(tribe_id)));

-- activity_hosts ------------------------------------------------------------------
create policy "hosts: visible with the activity" on public.activity_hosts
  for select to authenticated using (public.can_view_activity(activity_id));
-- Co-hosts are added and removed by add_co_host() / remove_co_host().

-- participations ------------------------------------------------------------------
create policy "participations: visible with the activity" on public.participations
  for select to authenticated using (user_id = (select auth.uid()) or public.can_view_activity(activity_id));
-- Join / leave / decide go through RPC functions (capacity and waitlist rules).

-- activity_invites ----------------------------------------------------------------
create policy "invites: host and invitee read" on public.activity_invites
  for select to authenticated using (user_id = (select auth.uid()) or public.is_activity_host(activity_id));
create policy "invites: hosts invite colleagues" on public.activity_invites
  for insert to authenticated
  with check (
    public.is_activity_host(activity_id)
    and invited_by = (select auth.uid())
    and exists (
      select 1 from public.activities a
      join public.organization_members m on m.organization_id = a.organization_id
      where a.id = activity_id and m.user_id = activity_invites.user_id and m.status = 'active'
    )
  );
create policy "invites: hosts revoke" on public.activity_invites
  for delete to authenticated using (public.is_activity_host(activity_id));

-- activity_private_details: hosts and confirmed participants only --------------------
create policy "private details: hosts and going participants read" on public.activity_private_details
  for select to authenticated
  using (
    public.is_activity_host(activity_id)
    or exists (select 1 from public.participations p
               where p.activity_id = activity_private_details.activity_id
                 and p.user_id = (select auth.uid()) and p.status = 'going')
  );
create policy "private details: hosts write" on public.activity_private_details
  for insert to authenticated with check (public.is_activity_host(activity_id));
create policy "private details: hosts update" on public.activity_private_details
  for update to authenticated using (public.is_activity_host(activity_id)) with check (public.is_activity_host(activity_id));
create policy "private details: hosts delete" on public.activity_private_details
  for delete to authenticated using (public.is_activity_host(activity_id));

-- activity_orders (Food Order module) -----------------------------------------------
create policy "orders: visible to participants" on public.activity_orders
  for select to authenticated using (public.can_view_activity(activity_id));
create policy "orders: participants add their own" on public.activity_orders
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.participations p
                where p.activity_id = activity_orders.activity_id and p.user_id = (select auth.uid()) and p.status = 'going')
  );
create policy "orders: edit own" on public.activity_orders
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "orders: delete own or host" on public.activity_orders
  for delete to authenticated using (user_id = (select auth.uid()) or public.is_activity_host(activity_id));

-- conversations and chat -----------------------------------------------------------
create policy "conversations: members read" on public.conversations
  for select to authenticated using (public.is_conversation_member(id));

create policy "conversation members: read same conversation" on public.conversation_members
  for select to authenticated using (public.is_conversation_member(conversation_id));
create policy "conversation members: update own read state" on public.conversation_members
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy "messages: members read" on public.messages
  for select to authenticated using (public.is_conversation_member(conversation_id));
create policy "messages: members write" on public.messages
  for insert to authenticated
  with check (author_id = (select auth.uid()) and public.is_conversation_member(conversation_id));
create policy "messages: authors edit" on public.messages
  for update to authenticated
  using (author_id = (select auth.uid()) and public.is_conversation_member(conversation_id))
  with check (author_id = (select auth.uid()));
-- Deleting (own or moderation) goes through delete_message().

create policy "message reports: reporter and moderators read" on public.message_reports
  for select to authenticated using (reporter_id = (select auth.uid()) or public.is_org_moderator(organization_id));
create policy "message reports: members report" on public.message_reports
  for insert to authenticated
  with check (
    reporter_id = (select auth.uid()) and status = 'open'
    and exists (select 1 from public.messages m
                where m.id = message_id and m.organization_id = message_reports.organization_id
                  and public.is_conversation_member(m.conversation_id))
  );

-- notifications ---------------------------------------------------------------------
create policy "notifications: own" on public.notifications
  for select to authenticated using (user_id = (select auth.uid()));
create policy "notifications: mark own read" on public.notifications
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "notifications: delete own" on public.notifications
  for delete to authenticated using (user_id = (select auth.uid()));

create policy "push tokens: own" on public.push_tokens
  for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy "notification preferences: own" on public.notification_preferences
  for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- reports -------------------------------------------------------------------------
create policy "reports: reporter and moderators read" on public.reports
  for select to authenticated using (reporter_id = (select auth.uid()) or public.is_org_moderator(organization_id));
create policy "reports: members report" on public.reports
  for insert to authenticated
  with check (reporter_id = (select auth.uid()) and status = 'open' and public.is_active_member(organization_id));

-- approvals -------------------------------------------------------------------------
create policy "approvals: requester and moderators read" on public.approvals
  for select to authenticated using (requested_by = (select auth.uid()) or public.is_org_moderator(organization_id));

-- audit log -------------------------------------------------------------------------
create policy "audit log: admins read" on public.audit_log
  for select to authenticated using (public.is_org_admin(organization_id));

-- billing ---------------------------------------------------------------------------
create policy "plans: everyone reads" on public.plans
  for select to authenticated using (true);
create policy "subscriptions: members read" on public.organization_subscriptions
  for select to authenticated using (public.is_active_member(organization_id));
