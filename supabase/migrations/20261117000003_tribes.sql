-- Tribes: interest communities inside an organization. Any full member can create one,
-- with no approval. The leader (and moderators) decide who joins.

create table public.tribes (
  id uuid primary key default public.uuid_generate_v7(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  name text not null check (char_length(name) between 2 and 60),
  slug text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 60),
  description text check (char_length(description) <= 2000),
  cover_path text,
  join_policy public.join_policy not null default 'open',
  is_listed boolean not null default true,
  leader_id uuid not null references auth.users (id),
  status public.record_status not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, slug)
);

create index tribes_org_idx on public.tribes (organization_id) where status = 'active';
create index tribes_name_trgm_idx on public.tribes using gin (name extensions.gin_trgm_ops);

create table public.tribe_members (
  tribe_id uuid not null references public.tribes (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  role public.tribe_role not null default 'member',
  status public.tribe_member_status not null default 'active',
  message text check (char_length(message) <= 500),
  requested_at timestamptz not null default now(),
  decided_by uuid references auth.users (id) on delete set null,
  decided_at timestamptz,
  primary key (tribe_id, user_id)
);

create index tribe_members_user_idx on public.tribe_members (user_id, status);
-- Exactly one active leader per tribe.
create unique index tribe_one_leader_idx on public.tribe_members (tribe_id)
  where role = 'leader' and status = 'active';

create trigger tribes_updated_at before update on public.tribes
  for each row execute function private.set_updated_at();

-- Helpers ---------------------------------------------------------------------

create or replace function public.is_tribe_member(tribe uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.tribe_members tm
    where tm.tribe_id = tribe and tm.user_id = (select auth.uid()) and tm.status = 'active'
  );
$$;

create or replace function public.has_tribe_role(tribe uuid, roles public.tribe_role[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.tribe_members tm
    where tm.tribe_id = tribe and tm.user_id = (select auth.uid())
      and tm.status = 'active' and tm.role = any (roles)
  );
$$;

create or replace function public.can_view_tribe(tribe uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.tribes t
    where t.id = tribe
      and public.is_active_member(t.organization_id)
      and (t.is_listed or public.is_tribe_member(t.id) or public.is_org_moderator(t.organization_id))
  );
$$;

-- The creator becomes the leader automatically.
create or replace function private.on_tribe_created()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.tribe_members (tribe_id, user_id, organization_id, role, status, decided_by, decided_at)
  values (new.id, new.leader_id, new.organization_id, 'leader', 'active', new.leader_id, now());
  return new;
end;
$$;

create trigger tribes_after_insert
  after insert on public.tribes
  for each row execute function private.on_tribe_created();

-- Members cannot change who leads a tribe or move it to another organization by a
-- plain update; leadership transfers go through transfer_tribe_leadership().
create or replace function private.guard_tribe_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.organization_id <> old.organization_id then
    raise exception 'organization_id is immutable' using errcode = '42501';
  end if;
  if new.leader_id <> old.leader_id and coalesce(current_setting('app.system_change', true), '') <> 'on' then
    raise exception 'use transfer_tribe_leadership()' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger tribes_guard_update
  before update on public.tribes
  for each row execute function private.guard_tribe_update();
