create type public.building_issue_priority as enum ('low', 'medium', 'critical');

create table public.building_details (
  organization_id uuid primary key references public.organizations(id) on delete cascade,
  street text not null check (char_length(btrim(street)) between 1 and 160),
  manager text not null default '' check (char_length(manager) <= 120),
  bank_accounts text not null default '' check (char_length(bank_accounts) <= 500),
  manager_phone text not null default '' check (manager_phone ~ '^([+]?[0-9]{3,20})?$'),
  electrician_phone text not null default '' check (electrician_phone ~ '^([+]?[0-9]{3,20})?$'),
  plumber_phone text not null default '' check (plumber_phone ~ '^([+]?[0-9]{3,20})?$'),
  maintenance_phone text not null default '' check (maintenance_phone ~ '^([+]?[0-9]{3,20})?$'),
  check (organization_id = '01a24000-0000-7000-8000-000000000024')
);

create table public.building_issues (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.building_details(organization_id) on delete cascade,
  reporter_id uuid default auth.uid() references auth.users(id) on delete set null,
  description text not null check (char_length(btrim(description)) between 1 and 4000),
  priority public.building_issue_priority not null,
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);

create index building_issues_open_idx on public.building_issues (organization_id, created_at desc, id desc)
  where resolved_at is null;

alter table public.building_details enable row level security;
alter table public.building_issues enable row level security;
revoke all on public.building_details, public.building_issues from public, anon, authenticated;
grant select on public.building_details to authenticated;
grant update (street, manager, bank_accounts, manager_phone, electrician_phone, plumber_phone, maintenance_phone)
  on public.building_details to authenticated;
grant select (id, organization_id, description, priority, created_at, resolved_at) on public.building_issues to authenticated;
grant insert (organization_id, description, priority) on public.building_issues to authenticated;
grant update (resolved_at) on public.building_issues to authenticated;

-- Require an actual building membership, including for platform superowners.
create policy "active residents read building details" on public.building_details
  for select to authenticated using (
    public.is_active_member(organization_id) and exists (
      select 1 from public.organization_members m
      where m.organization_id = building_details.organization_id and m.user_id = (select auth.uid()) and m.status = 'active'
    )
  );
create policy "active building admins edit details" on public.building_details
  for update to authenticated using (
    public.is_active_member(organization_id) and exists (
      select 1 from public.organization_members m
      where m.organization_id = building_details.organization_id and m.user_id = (select auth.uid())
        and m.status = 'active' and m.role in ('owner', 'admin')
    )
  );
create policy "active residents read building issues" on public.building_issues
  for select to authenticated using (
    public.is_active_member(organization_id) and exists (
      select 1 from public.organization_members m
      where m.organization_id = building_issues.organization_id and m.user_id = (select auth.uid()) and m.status = 'active'
    )
  );
create policy "active residents report building issues" on public.building_issues
  for insert to authenticated with check (
    reporter_id = (select auth.uid()) and public.is_active_member(organization_id) and exists (
      select 1 from public.organization_members m
      where m.organization_id = building_issues.organization_id and m.user_id = (select auth.uid()) and m.status = 'active'
    )
  );
create policy "active building admins resolve issues" on public.building_issues
  for update to authenticated using (
    resolved_at is null and public.is_active_member(organization_id) and exists (
      select 1 from public.organization_members m
      where m.organization_id = building_issues.organization_id and m.user_id = (select auth.uid())
        and m.status = 'active' and m.role in ('owner', 'admin')
    )
  ) with check (
    resolved_at is not null and public.is_active_member(organization_id) and exists (
      select 1 from public.organization_members m
      where m.organization_id = building_issues.organization_id and m.user_id = (select auth.uid())
        and m.status = 'active' and m.role in ('owner', 'admin')
    )
  );

alter table public.organizations add constraint durmitorska_24_private
  check (id <> '01a24000-0000-7000-8000-000000000024' or not is_listed);
alter table public.tribes add constraint durmitorska_24_no_groups
  check (organization_id <> '01a24000-0000-7000-8000-000000000024');
alter table public.activities add constraint durmitorska_24_no_activities
  check (organization_id <> '01a24000-0000-7000-8000-000000000024');
alter table public.activity_types add constraint durmitorska_24_no_activity_types
  check (organization_id <> '01a24000-0000-7000-8000-000000000024');
alter table public.offices add constraint durmitorska_24_no_offices
  check (organization_id <> '01a24000-0000-7000-8000-000000000024');
alter table public.organization_domains add constraint durmitorska_24_no_domains
  check (organization_id <> '01a24000-0000-7000-8000-000000000024');

create function private.suppress_building_group_notifications()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.organization_id = '01a24000-0000-7000-8000-000000000024'
    and (new.type ~ '^(tribe|group|activity)_' or new.payload ? 'tribe_id')
  then
    return null;
  end if;
  return new;
end;
$$;
create trigger building_no_group_notifications before insert or update on public.notifications
  for each row execute function private.suppress_building_group_notifications();

-- Use the deployment connection and a verified owner address to provision the tenant.
create function private.provision_durmitorska_24(owner_email text)
returns uuid language plpgsql set search_path = '' as $$
declare
  owner_id uuid;
  building_id constant uuid := '01a24000-0000-7000-8000-000000000024';
  created_id uuid;
begin
  select id into strict owner_id from auth.users
  where email_confirmed_at is not null and lower(email) = lower(btrim(owner_email));

  insert into public.organizations (id, name, slug, is_listed, created_by)
  values (building_id, 'DURMITORSKA 24', 'durmitorska-24-building', false, owner_id)
  on conflict (id) do nothing returning id into created_id;

  if created_id is not null then
    insert into public.organization_members (organization_id, user_id, role, status)
    values (created_id, owner_id, 'owner', 'active');
    insert into public.building_details (organization_id, street) values (created_id, 'Durmitorska 24');
  elsif not exists (
    select 1 from public.organizations where id = building_id and created_by = owner_id and deleted_at is null
  ) then
    raise exception 'Building is already reserved by an existing organization' using errcode = '23505';
  end if;
  return building_id;
end;
$$;

revoke execute on function private.provision_durmitorska_24(text) from public, anon, authenticated;

-- The private workspace is bound to the verified owner without storing their
-- email in source control. Provision now or when that Auth identity is verified.
create function private.provision_durmitorska_on_confirmation()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not exists (
    select 1 from public.organizations where id = '01a24000-0000-7000-8000-000000000024'
  ) then
    perform private.provision_durmitorska_24(new.email);
  end if;
  return new;
end;
$$;

revoke execute on function private.provision_durmitorska_on_confirmation() from public, anon, authenticated;

create trigger durmitorska_24_on_confirmation
  after insert or update of email_confirmed_at, email on auth.users
  for each row when (
    new.email_confirmed_at is not null
    and encode(sha256(convert_to(lower(new.email), 'UTF8')), 'hex') = '8667c8c1136ae40c571be4750beb46350caba98145ecf08470c02a6d9f59c1b2'
  ) execute function private.provision_durmitorska_on_confirmation();

do $$
begin
  perform private.provision_durmitorska_24(u.email) from auth.users u
  where u.email_confirmed_at is not null
    and encode(sha256(convert_to(lower(u.email), 'UTF8')), 'hex') = '8667c8c1136ae40c571be4750beb46350caba98145ecf08470c02a6d9f59c1b2';
end;
$$;
