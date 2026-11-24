begin;

-- The platform role belongs to one Auth identity independently of tenant membership.
create table private.platform_superowner (
  singleton boolean primary key default true check (singleton),
  user_id uuid not null references auth.users (id) on delete cascade
);

alter table private.platform_superowner enable row level security;
revoke all on private.platform_superowner from public, anon, authenticated, service_role;

create function public.is_superowner()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from private.platform_superowner
    where user_id = (select auth.uid())
  );
$$;

revoke execute on function public.is_superowner() from public, anon;
grant execute on function public.is_superowner() to authenticated;

-- Keep membership queries tied to real memberships. Platform access is evaluated
-- separately so administering an org never enrolls the superowner as a member.
create or replace function public.is_active_member(org uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.organizations o
    where o.id = org and o.deleted_at is null
      and (
        (select public.is_superowner())
        or exists (
          select 1 from public.organization_members m
          where m.organization_id = o.id and m.user_id = (select auth.uid()) and m.status = 'active'
        )
      )
  );
$$;

create or replace function public.has_org_role(org uuid, roles public.org_role[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (
    'owner'::public.org_role = any (roles)
    and (select public.is_superowner())
    and exists (select 1 from public.organizations o where o.id = org and o.deleted_at is null)
  ) or exists (
    select 1 from public.organization_members m
    where m.organization_id = org and m.user_id = (select auth.uid())
      and m.status = 'active' and m.role = any (roles)
  );
$$;

create policy "organizations: superowner reads all" on public.organizations
  for select to authenticated using ((select public.is_superowner()));

create policy "profiles: superowner reads organization members" on public.profiles
  for select to authenticated using (
    (select public.is_superowner())
    and exists (select 1 from public.organization_members m where m.user_id = profiles.id)
  );

create function private.delete_organization(p_org uuid)
returns void
language plpgsql
set search_path = ''
as $$
begin
  -- The tenant foreign keys remove dependent records in the same transaction.
  delete from public.organizations where id = p_org;
  if found then
    perform private.audit(null, 'organization.deleted', 'organization', p_org, null, null);
  end if;
end;
$$;

revoke execute on function private.delete_organization(uuid) from public, anon, authenticated, service_role;

create function public.delete_organization(p_org uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_superowner() then
    perform private.deny('only the superowner can delete an organization');
  end if;

  perform private.delete_organization(p_org);
end;
$$;

revoke execute on function public.delete_organization(uuid) from public, anon;
grant execute on function public.delete_organization(uuid) to authenticated;

-- Reserve names using a unique key that also tracks existing duplicates. An
-- existing duplicate keeps its current name and continues to reserve it.
create table private.organization_name_claims (
  normalized_name text primary key,
  organization_count integer not null check (organization_count > 0)
);

alter table private.organization_name_claims enable row level security;
revoke all on private.organization_name_claims from public, anon, authenticated, service_role;

lock table public.organizations in share row exclusive mode;

create function private.normalize_organization_name(name text)
returns text
language sql
immutable
strict
set search_path = ''
as $$
  select lower(btrim(regexp_replace(name, '[[:space:]]+', ' ', 'g')));
$$;

insert into private.organization_name_claims (normalized_name, organization_count)
select private.normalize_organization_name(name), count(*)::integer
from public.organizations
group by 1;

create function private.sync_organization_name()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  old_name text;
  new_name text;
  remaining integer;
begin
  if tg_op <> 'INSERT' then
    old_name := private.normalize_organization_name(old.name);
  end if;
  if tg_op <> 'DELETE' then
    new_name := private.normalize_organization_name(new.name);
  end if;
  if old_name is not distinct from new_name then
    return null;
  end if;

  if new_name is not null then
    insert into private.organization_name_claims (normalized_name, organization_count)
    values (new_name, 1)
    on conflict (normalized_name) do nothing;
    if not found then
      raise exception using errcode = '23505', message = 'organization_name_taken';
    end if;
  end if;

  if old_name is not null then
    select organization_count into strict remaining
    from private.organization_name_claims
    where normalized_name = old_name
    for update;
    if remaining = 1 then
      delete from private.organization_name_claims where normalized_name = old_name;
    else
      update private.organization_name_claims
      set organization_count = remaining - 1
      where normalized_name = old_name;
    end if;
  end if;

  return null;
end;
$$;

create trigger organizations_sync_name
  after insert or update of name or delete on public.organizations
  for each row execute function private.sync_organization_name();

commit;
