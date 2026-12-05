create or replace function private.studio_reminders() returns void
language sql set search_path='' as $$
  with due as (
    select concat(s.id,'/',extract(epoch from s.starts)) as key, 'studio_upcoming' as kind,
      coalesce(s.org,c.org) as org, coalesce(s.trial_name,c.name) as name, c.account
    from private.studio_sessions s
    left join private.studio_packages p on p.id=s.package
    left join private.studio_clients c on c.id=coalesce(s.client,p.client)
    where c.archived_at is null and s.status='booked' and s.starts>now() and s.starts<=now()+interval '15 minutes'
    union all
    select p.id::text, 'studio_renewal', c.org,c.name,c.account
    from private.studio_packages p join private.studio_clients c on c.id=p.client
    where c.archived_at is null and c.account is not null and (now() at time zone 'Europe/Belgrade')::date between p.paid and p.expires
      and (p.expires <= (now() at time zone 'Europe/Belgrade')::date+3
        or p.credits-p.opening_used-(select count(*) from private.studio_sessions s where s.package=p.id and s.status='held')<=1)
      and not exists(select from private.studio_packages later where later.client=p.client and later.expires>p.expires)
    union all
    select 'internal-completed/' || p.id::text, 'studio_renewal', c.org, c.name, null::uuid
    from private.studio_packages p
    join private.studio_clients c on c.id = p.client
    cross join lateral (
      select count(*) as held, max(s.starts + make_interval(mins => s.minutes)) as last_ends
      from private.studio_sessions s where s.package = p.id and s.status = 'held'
    ) completed
    where c.archived_at is null and c.account is null
      and p.opening_used + completed.held >= p.credits
      and completed.last_ends <= now()
      and not exists (select 1 from private.studio_packages later where later.client = p.client and later.expires > p.expires)
  ), recipients as (
    select d.*, m.user_id, m.role, o.name as organization_name from due d join public.organization_members m on m.organization_id=d.org
    join public.organizations o on o.id=d.org and o.deleted_at is null
    where m.status='active' and (m.role='owner' or m.user_id=d.account)
  ), sent as (
    insert into private.studio_alerts select key,user_id from recipients on conflict do nothing returning *
  )
  insert into public.notifications(user_id,organization_id,type,payload)
  select r.user_id, r.org,
    case when r.kind = 'studio_upcoming' and r.role <> 'owner' then 'studio_member_upcoming' else r.kind end,
    jsonb_build_object('studio_org', r.org, 'client_name', r.name, 'subject_name',
      case when r.kind = 'studio_upcoming' and r.role <> 'owner' then r.organization_name end)
  from recipients r join sent on sent.event_key=r.key and sent.recipient=r.user_id;
$$;
