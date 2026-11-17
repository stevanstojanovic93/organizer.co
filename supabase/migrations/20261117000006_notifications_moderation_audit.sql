-- Notifications, push tokens, preferences, reports, approvals and the audit log.

create table public.notifications (
  id uuid primary key default public.uuid_generate_v7(),
  user_id uuid not null references auth.users (id) on delete cascade,
  organization_id uuid references public.organizations (id) on delete cascade,
  -- i18n key suffix, e.g. 'tribe_join_request', rendered in the recipient's locale
  type text not null check (type ~ '^[a-z_]+$'),
  payload jsonb not null default '{}'::jsonb,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create index notifications_user_idx on public.notifications (user_id, created_at desc);

create table public.push_tokens (
  id uuid primary key default public.uuid_generate_v7(),
  user_id uuid not null references auth.users (id) on delete cascade,
  token text not null unique check (char_length(token) <= 255),
  platform text not null check (platform in ('ios', 'android', 'web')),
  last_seen_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create table public.notification_preferences (
  user_id uuid not null references auth.users (id) on delete cascade,
  trigger text not null check (trigger ~ '^[a-z_]+$'),
  channel text not null check (channel in ('push', 'email', 'in_app')),
  enabled boolean not null default true,
  primary key (user_id, trigger, channel)
);

create table public.reports (
  id uuid primary key default public.uuid_generate_v7(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  subject_type text not null check (subject_type in ('activity', 'tribe', 'user')),
  subject_id uuid not null,
  reporter_id uuid not null references auth.users (id) on delete cascade,
  reason text not null check (char_length(reason) between 1 and 500),
  status public.report_status not null default 'open',
  handled_by uuid references auth.users (id) on delete set null,
  handled_at timestamptz,
  created_at timestamptz not null default now(),
  unique (subject_type, subject_id, reporter_id)
);

-- Only custom activity types and org sign-up (when an org restricts it) are approved.
-- Tribes and activities are never pre-approved.
create table public.approvals (
  id uuid primary key default public.uuid_generate_v7(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  subject_type text not null check (subject_type in ('activity_type', 'member')),
  subject_id uuid not null,
  status public.approval_status not null default 'pending',
  requested_by uuid references auth.users (id) on delete set null,
  decided_by uuid references auth.users (id) on delete set null,
  reason text check (char_length(reason) <= 500),
  created_at timestamptz not null default now(),
  decided_at timestamptz
);

create index approvals_pending_idx on public.approvals (organization_id) where status = 'pending';

-- Append-only: no grants allow update or delete; rows are written by SECURITY DEFINER functions.
create table public.audit_log (
  id bigint generated always as identity primary key,
  organization_id uuid references public.organizations (id) on delete cascade,
  actor_id uuid references auth.users (id) on delete set null,
  action text not null,
  subject_type text not null,
  subject_id uuid,
  before jsonb,
  after jsonb,
  created_at timestamptz not null default now()
);

create index audit_log_org_idx on public.audit_log (organization_id, created_at desc);

create or replace function private.audit(org uuid, action text, subject_type text, subject_id uuid, before jsonb, after jsonb)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.audit_log (organization_id, actor_id, action, subject_type, subject_id, before, after)
  values (org, auth.uid(), action, subject_type, subject_id, before, after);
$$;

-- Inserts an in-app notification. Push / email delivery is done by the `send-notification`
-- Edge Function, triggered by a database webhook on INSERT into public.notifications.
create or replace function private.notify(recipient uuid, org uuid, notification_type text, data jsonb)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.notifications (user_id, organization_id, type, payload)
  select recipient, org, notification_type, data
  where recipient is distinct from auth.uid()
    and not exists (
      select 1 from public.notification_preferences np
      where np.user_id = recipient and np.trigger = notification_type and np.channel = 'in_app' and not np.enabled
    );
$$;
