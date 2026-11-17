-- Billing-ready plan model. Everyone is on the free plan at launch; paid plans can be
-- switched on later (Stripe via Edge Functions + webhooks) without a schema change.

create table public.plans (
  key text primary key check (key ~ '^[a-z_]+$'),
  name_key text not null,
  -- null limit = unlimited, e.g. {"members": null, "custom_activity_types": 5}
  limits jsonb not null default '{}'::jsonb,
  features text[] not null default '{}',
  is_active boolean not null default false,
  sort_order integer not null default 100
);

create table public.organization_subscriptions (
  organization_id uuid primary key references public.organizations (id) on delete cascade,
  plan_key text not null references public.plans (key),
  status text not null default 'active' check (status in ('active', 'trialing', 'past_due', 'cancelled')),
  seats integer check (seats > 0),
  current_period_end timestamptz,
  provider text check (provider in ('stripe')),
  provider_customer_id text,
  provider_subscription_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- The free plan is required by the schema (every organization references it), so it is
-- created here; other plans and plan details are maintained by the seed script.
insert into public.plans (key, name_key, limits, features, is_active, sort_order)
values ('free', 'plans.free.name', '{}'::jsonb, array['chat', 'tribes', 'activities'], true, 0)
on conflict (key) do nothing;

create trigger organization_subscriptions_updated_at before update on public.organization_subscriptions
  for each row execute function private.set_updated_at();

-- Every new organization starts on the free plan.
create or replace function private.on_organization_created()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.organization_subscriptions (organization_id, plan_key)
  values (new.id, 'free')
  on conflict do nothing;
  return new;
end;
$$;

create trigger organizations_after_insert
  after insert on public.organizations
  for each row execute function private.on_organization_created();

-- Entitlement checks used by RLS, RPCs and the app.
create or replace function public.has_feature(org uuid, feature text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.organization_subscriptions s
    join public.plans p on p.key = s.plan_key
    where s.organization_id = org and s.status in ('active', 'trialing') and feature = any (p.features)
  );
$$;

create or replace function public.within_limit(org uuid, limit_key text, current_count bigint)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select (p.limits ->> limit_key) is null or current_count < (p.limits ->> limit_key)::bigint
    from public.organization_subscriptions s
    join public.plans p on p.key = s.plan_key
    where s.organization_id = org
  ), false);
$$;
