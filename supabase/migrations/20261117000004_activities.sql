-- Activity types (schema-driven templates) and activities (shared core + typed details).

create table public.activity_types (
  id uuid primary key default public.uuid_generate_v7(),
  -- null = platform type available to every organization
  organization_id uuid references public.organizations (id) on delete cascade,
  key text not null check (key ~ '^[a-z0-9]+(_[a-z0-9]+)*$'),
  icon text not null default 'sparkles',
  -- JSON Schema for activities.details, and a UI schema (field order, widgets, i18n keys)
  details_schema jsonb not null default '{"type": "object"}'::jsonb,
  ui_schema jsonb not null default '{}'::jsonb,
  schema_version integer not null default 1 check (schema_version > 0),
  -- optional shared modules: orders, teams, checklist, voting
  modules text[] not null default '{}',
  -- defaults for new activities, e.g. {"min_participants": 2, "max_participants": 4}
  defaults jsonb not null default '{}'::jsonb,
  sort_order integer not null default 100,
  status public.record_status not null default 'active',
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique nulls not distinct (organization_id, key),
  check (modules <@ array['orders', 'teams', 'checklist', 'voting']::text[])
);

create trigger activity_types_updated_at before update on public.activity_types
  for each row execute function private.set_updated_at();

create table public.activities (
  id uuid primary key default public.uuid_generate_v7(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  tribe_id uuid references public.tribes (id) on delete cascade,
  type_id uuid not null references public.activity_types (id),
  host_id uuid not null references auth.users (id),
  title text not null check (char_length(title) between 2 and 120),
  description text check (char_length(description) <= 2000),
  visibility public.activity_visibility not null default 'organization',
  schedule_kind public.schedule_kind not null default 'fixed',
  starts_at timestamptz,
  ends_at timestamptz,
  recurrence text check (recurrence is null or recurrence like 'RRULE:%'),
  -- {"kind": "office|venue|online|tbd", "name": "...", "address": "...", "lat": 0, "lng": 0, "url": "..."}
  location jsonb not null default '{"kind": "tbd"}'::jsonb,
  office_id uuid references public.offices (id) on delete set null,
  min_participants integer not null default 2 check (min_participants >= 1),
  max_participants integer check (max_participants is null or max_participants >= 1),
  join_policy public.join_policy not null default 'open',
  waitlist_enabled boolean not null default true,
  join_deadline timestamptz,
  status public.activity_status not null default 'published',
  tags text[] not null default '{}',
  details jsonb not null default '{}'::jsonb,
  schema_version integer not null default 1,
  cancelled_reason text check (char_length(cancelled_reason) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  check (max_participants is null or max_participants >= min_participants),
  check (ends_at is null or starts_at is null or ends_at >= starts_at),
  check (schedule_kind <> 'fixed' or starts_at is not null),
  check (visibility <> 'tribe' or tribe_id is not null),
  check (location ? 'kind' and location ->> 'kind' in ('office', 'venue', 'online', 'tbd'))
);

create index activities_feed_idx on public.activities (organization_id, starts_at) where deleted_at is null;
create index activities_type_idx on public.activities (organization_id, type_id, status);
create index activities_tribe_idx on public.activities (tribe_id, starts_at);
create index activities_details_idx on public.activities using gin (details jsonb_path_ops);
create index activities_tags_idx on public.activities using gin (tags);
create index activities_title_trgm_idx on public.activities using gin (title extensions.gin_trgm_ops);

create trigger activities_updated_at before update on public.activities
  for each row execute function private.set_updated_at();

create table public.activity_hosts (
  activity_id uuid not null references public.activities (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role public.activity_host_role not null default 'co_host',
  created_at timestamptz not null default now(),
  primary key (activity_id, user_id)
);

create table public.participations (
  activity_id uuid not null references public.activities (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  status public.participation_status not null,
  -- waitlist order (lower = earlier)
  position bigint,
  note text check (char_length(note) <= 500),
  decided_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (activity_id, user_id)
);

create index participations_user_idx on public.participations (user_id, status);
create index participations_waitlist_idx on public.participations (activity_id, position) where status = 'waitlisted';

create trigger participations_updated_at before update on public.participations
  for each row execute function private.set_updated_at();

create table public.activity_invites (
  activity_id uuid not null references public.activities (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  invited_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (activity_id, user_id)
);

-- Details only the hosts and confirmed ("going") participants may see, e.g. the home
-- address for a housewarming party. Deleted automatically when the activity is removed.
create table public.activity_private_details (
  activity_id uuid primary key references public.activities (id) on delete cascade,
  details jsonb not null default '{}'::jsonb check (jsonb_typeof(details) = 'object'),
  updated_at timestamptz not null default now()
);

create trigger activity_private_details_updated_at before update on public.activity_private_details
  for each row execute function private.set_updated_at();

-- Food Order module: one row per person's order.
create table public.activity_orders (
  id uuid primary key default public.uuid_generate_v7(),
  activity_id uuid not null references public.activities (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  item text not null check (char_length(item) between 1 and 200),
  note text check (char_length(note) <= 300),
  price_cents integer check (price_cents >= 0),
  currency char(3) not null default 'RSD',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index activity_orders_activity_idx on public.activity_orders (activity_id);

create trigger activity_orders_updated_at before update on public.activity_orders
  for each row execute function private.set_updated_at();

-- Helpers ---------------------------------------------------------------------

create or replace function public.is_activity_host(activity uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.activity_hosts h where h.activity_id = activity and h.user_id = (select auth.uid()));
$$;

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
        or public.is_org_moderator(a.organization_id)
      )
  );
$$;

-- Integrity: same organization across activity, tribe, type and office; details match the type schema.
create or replace function private.validate_activity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  t record;
begin
  select at.organization_id, at.details_schema, at.schema_version, at.status
    into t
  from public.activity_types at where at.id = new.type_id;

  if not found then
    raise exception 'unknown activity type' using errcode = '23503';
  end if;
  if t.organization_id is not null and t.organization_id <> new.organization_id then
    raise exception 'activity type belongs to another organization' using errcode = '42501';
  end if;
  if tg_op = 'INSERT' and t.status <> 'active' then
    raise exception 'activity type is not active' using errcode = '22023';
  end if;
  if new.tribe_id is not null and not exists (
    select 1 from public.tribes tr where tr.id = new.tribe_id and tr.organization_id = new.organization_id
  ) then
    raise exception 'tribe belongs to another organization' using errcode = '42501';
  end if;
  if new.office_id is not null and not exists (
    select 1 from public.offices o where o.id = new.office_id and o.organization_id = new.organization_id
  ) then
    raise exception 'office belongs to another organization' using errcode = '42501';
  end if;

  if tg_op = 'INSERT' or new.details is distinct from old.details or new.type_id <> old.type_id then
    if not extensions.jsonb_matches_schema(t.details_schema::json, new.details) then
      raise exception 'details do not match the activity type schema' using errcode = '22023';
    end if;
    new.schema_version := t.schema_version;
  end if;

  return new;
end;
$$;

create trigger activities_validate
  before insert or update on public.activities
  for each row execute function private.validate_activity();

-- Status and ownership changes are made only by the RPC functions (which set
-- app.system_change), except a host publishing their own draft.
create or replace function private.guard_activity_update()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  system_change boolean := coalesce(current_setting('app.system_change', true), '') = 'on';
begin
  if new.organization_id <> old.organization_id or new.host_id <> old.host_id or new.type_id <> old.type_id then
    raise exception 'organization, host and type are immutable' using errcode = '42501';
  end if;
  if not system_change then
    if new.status <> old.status and not (old.status = 'draft' and new.status = 'published') then
      raise exception 'status changes go through RPC functions' using errcode = '42501';
    end if;
    if new.deleted_at is distinct from old.deleted_at then
      raise exception 'use remove_activity()' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

create trigger activities_guard_update
  before update on public.activities
  for each row execute function private.guard_activity_update();

-- The creator becomes the host.
create or replace function private.on_activity_created()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.activity_hosts (activity_id, user_id, role) values (new.id, new.host_id, 'host');
  insert into public.participations (activity_id, user_id, organization_id, status)
  values (new.id, new.host_id, new.organization_id, 'going');
  perform private.refresh_activity_status(new.id);
  return new;
end;
$$;

create trigger activities_after_insert
  after insert on public.activities
  for each row execute function private.on_activity_created();

-- Recomputes published / confirmed / full from the number of people going.
create or replace function private.refresh_activity_status(activity uuid)
returns public.activity_status
language plpgsql
security definer
set search_path = ''
as $$
declare
  a record;
  going integer;
  next_status public.activity_status;
  prev_flag text := coalesce(current_setting('app.system_change', true), '');
begin
  select id, status, min_participants, max_participants into a
  from public.activities where id = activity for update;

  if a.status not in ('published', 'confirmed', 'full') then
    return a.status;
  end if;

  select count(*) into going from public.participations p
  where p.activity_id = activity and p.status = 'going';

  next_status := case
    when a.max_participants is not null and going >= a.max_participants then 'full'
    when going >= a.min_participants then 'confirmed'
    else 'published'
  end;

  if next_status <> a.status then
    perform set_config('app.system_change', 'on', true);
    update public.activities set status = next_status where id = activity;
    perform set_config('app.system_change', prev_flag, true);
  end if;

  return next_status;
end;
$$;
