-- Preserve shared groups when a leader leaves, including archived groups with no successor.
alter table public.tribes drop constraint tribes_scope_check;
alter table public.tribes add constraint tribes_scope_check check (
  (organization_id is not null and (leader_id is not null or status = 'archived'))
  or (organization_id is null and leader_id is null and is_listed and join_policy = 'open')
);

create function private.account_deletion_requires_owner(p_user uuid)
returns boolean
language sql stable set search_path = ''
as $$
  select exists (
    select 1
    from public.organization_members owner
    join public.organizations org on org.id = owner.organization_id
    where owner.user_id = p_user and owner.role = 'owner' and org.deleted_at is null
      and exists (
        select 1 from public.organization_members other
        where other.organization_id = org.id and other.user_id <> p_user
      )
      and not exists (
        select 1 from public.organization_members other
        where other.organization_id = org.id and other.user_id <> p_user
          and other.role = 'owner' and other.status = 'active'
      )
  );
$$;

-- Service-only preflight and a bounded batch for the Storage API.
-- Removing objects through the API also removes their backing files.
create function public.account_deletion_objects(p_user uuid)
returns table (bucket_id text, name text)
language plpgsql security definer set search_path = ''
as $$
begin
  if private.account_deletion_requires_owner(p_user) then
    raise exception 'account_deletion_requires_owner' using errcode = 'P0001';
  end if;

  return query
    select obj.bucket_id, obj.name from storage.objects obj
    where obj.owner_id = p_user::text
      or (obj.bucket_id in ('avatars', 'covers', 'chat-attachments')
          and split_part(obj.name, '/', 1) = p_user::text)
    order by obj.bucket_id, obj.name
    limit 100;
end;
$$;

revoke execute on function public.account_deletion_objects(uuid) from public, anon, authenticated;
grant execute on function public.account_deletion_objects(uuid) to service_role;

create function private.cleanup_deleted_account()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  org record;
begin
  -- Serialize concurrent owner deletions in the same organization.
  perform 1 from public.organizations o
    join public.organization_members m on m.organization_id = o.id
    where m.user_id = old.id and m.role = 'owner'
    order by o.id for update of o;

  if private.account_deletion_requires_owner(old.id) then
    raise exception 'account_deletion_requires_owner' using errcode = 'P0001';
  end if;

  for org in select distinct organization_id from public.tribes where leader_id = old.id loop
    perform private.handover_tribes(org.organization_id, old.id);
  end loop;

  perform set_config('app.system_change', 'on', true);
  update public.tribes set status = 'archived', leader_id = null where leader_id = old.id;
  update public.tribes set cover_path = null where split_part(cover_path, '/', 1) = old.id::text;
  update public.organizations o set deleted_at = now()
    where deleted_at is null
      and exists (select 1 from public.organization_members m where m.organization_id = o.id and m.user_id = old.id and m.role = 'owner')
      and not exists (select 1 from public.organization_members m where m.organization_id = o.id and m.user_id <> old.id);

  delete from public.activities where host_id = old.id;
  update public.activities set cover_path = null where split_part(cover_path, '/', 1) = old.id::text;
  delete from public.invitations where email = lower(old.email);
  delete from public.reports where subject_type = 'user' and subject_id = old.id;
  delete from public.approvals where subject_type = 'member' and subject_id = old.id;
  delete from public.notifications where payload ->> 'user_id' = old.id::text;

  -- Keep audit events while removing the structured identifiers this app writes.
  update public.audit_log
    set subject_id = null, before = null, after = null
    where actor_id = old.id or (subject_type = 'user' and subject_id = old.id);
  update public.audit_log set before = null
    where before ->> 'user_id' = old.id::text or before ->> 'leader_id' = old.id::text;
  update public.audit_log set after = null
    where after ->> 'user_id' = old.id::text or after ->> 'leader_id' = old.id::text
      or after ->> 'email' = lower(old.email);
  return old;
end;
$$;

create trigger clean_up_organizer_account
  before delete on auth.users
  for each row execute function private.cleanup_deleted_account();

-- An access token may outlive its account. Require a live profile for uploads.
create policy "organizer uploads require an active account"
on storage.objects as restrictive for insert to authenticated
with check (
  bucket_id not in ('avatars', 'covers', 'chat-attachments')
  or exists (select 1 from public.profiles where id = (select auth.uid()))
);

create policy "organizer upload updates require an active account"
on storage.objects as restrictive for update to authenticated
using (
  bucket_id not in ('avatars', 'covers', 'chat-attachments')
  or exists (select 1 from public.profiles where id = (select auth.uid()))
);
