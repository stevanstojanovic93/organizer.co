-- Profiles, organizations (tenants), domains, offices, memberships, invitations.

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 80),
  avatar_path text,
  locale text not null default 'en' check (locale in ('en', 'sr-Latn')),
  time_zone text not null default 'Europe/Belgrade',
  theme public.theme_preference not null default 'system',
  interests text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.organizations (
  id uuid primary key default public.uuid_generate_v7(),
  name text not null check (char_length(name) between 2 and 120),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 60),
  logo_path text,
  -- Org settings, e.g. {"require_member_approval": false, "default_locale": "en"}
  settings jsonb not null default '{}'::jsonb,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table public.organization_domains (
  id uuid primary key default public.uuid_generate_v7(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  domain text not null unique check (domain = lower(domain) and domain ~ '^[a-z0-9.-]+\.[a-z]{2,}$'),
  verification_token text not null default encode(extensions.gen_random_bytes(16), 'hex'),
  verified_at timestamptz,
  auto_join boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.offices (
  id uuid primary key default public.uuid_generate_v7(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  city text,
  time_zone text not null default 'Europe/Belgrade',
  created_at timestamptz not null default now(),
  unique (organization_id, name)
);

create table public.organization_members (
  organization_id uuid not null references public.organizations (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role public.org_role not null default 'member',
  status public.member_status not null default 'active',
  department text check (char_length(department) <= 80),
  office_id uuid references public.offices (id) on delete set null,
  joined_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (organization_id, user_id)
);

create index organization_members_user_idx on public.organization_members (user_id);

create table public.invitations (
  id uuid primary key default public.uuid_generate_v7(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  email text not null check (email = lower(email)),
  role public.org_role not null default 'member',
  -- Only the SHA-256 of the token is stored; the raw token is sent once by email.
  token_hash text not null unique,
  expires_at timestamptz not null default now() + interval '7 days',
  invited_by uuid references auth.users (id) on delete set null,
  accepted_at timestamptz,
  created_at timestamptz not null default now()
);

create trigger profiles_updated_at before update on public.profiles
  for each row execute function private.set_updated_at();
create trigger organizations_updated_at before update on public.organizations
  for each row execute function private.set_updated_at();
create trigger organization_members_updated_at before update on public.organization_members
  for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------------
-- Permission helpers. SECURITY DEFINER so RLS policies can call them without
-- recursing into the policies of the tables they read. One source of truth for
-- both RLS and the app (exposed as RPC where useful).
-- ---------------------------------------------------------------------------

create or replace function public.is_active_member(org uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.organization_members m
    join public.organizations o on o.id = m.organization_id
    where m.organization_id = org
      and m.user_id = (select auth.uid())
      and m.status = 'active'
      and o.deleted_at is null
  );
$$;

create or replace function public.has_org_role(org uuid, roles public.org_role[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.organization_members m
    where m.organization_id = org
      and m.user_id = (select auth.uid())
      and m.status = 'active'
      and m.role = any (roles)
  );
$$;

create or replace function public.is_org_admin(org uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.has_org_role(org, array['owner', 'admin']::public.org_role[]);
$$;

create or replace function public.is_org_moderator(org uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.has_org_role(org, array['owner', 'admin', 'moderator']::public.org_role[]);
$$;

-- Members and above (not guests) can create tribes and post activities.
create or replace function public.is_full_member(org uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.has_org_role(org, array['owner', 'admin', 'moderator', 'member']::public.org_role[]);
$$;

-- True when the caller shares at least one active organization with the given user.
create or replace function public.shares_org_with(other uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.organization_members a
    join public.organization_members b on b.organization_id = a.organization_id
    where a.user_id = (select auth.uid()) and a.status = 'active'
      and b.user_id = other and b.status = 'active'
  );
$$;

-- ---------------------------------------------------------------------------
-- New user: create a profile and auto-join organizations by verified email domain.
-- ---------------------------------------------------------------------------

create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  email_domain text := lower(split_part(coalesce(new.email, ''), '@', 2));
  d record;
begin
  insert into public.profiles (id, display_name, locale)
  values (
    new.id,
    coalesce(nullif(new.raw_user_meta_data ->> 'display_name', ''), split_part(coalesce(new.email, 'user'), '@', 1)),
    case when new.raw_user_meta_data ->> 'locale' = 'sr-Latn' then 'sr-Latn' else 'en' end
  )
  on conflict (id) do nothing;

  if email_domain <> '' then
    for d in
      select od.organization_id, coalesce((o.settings ->> 'require_member_approval')::boolean, false) as needs_approval
      from public.organization_domains od
      join public.organizations o on o.id = od.organization_id
      where od.domain = email_domain and od.verified_at is not null and od.auto_join and o.deleted_at is null
    loop
      insert into public.organization_members (organization_id, user_id, role, status)
      values (d.organization_id, new.id, 'member', case when d.needs_approval then 'pending' else 'active' end::public.member_status)
      on conflict do nothing;
    end loop;
  end if;

  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();
