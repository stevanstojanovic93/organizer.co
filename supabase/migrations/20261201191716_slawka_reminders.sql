create function private.studio_reminders() returns void
language sql set search_path='' as $$
  with due as (
    select concat(s.id,'/',extract(epoch from s.starts)) as key, 'studio_upcoming' as kind,
      c.org, c.name, null::uuid as account
    from private.studio_sessions s join private.studio_packages p on p.id=s.package
    join private.studio_clients c on c.id=p.client
    where s.status='booked' and s.starts>now() and s.starts<=now()+interval '15 minutes'
    union all
    select p.id::text, 'studio_renewal', c.org,c.name,c.account
    from private.studio_packages p join private.studio_clients c on c.id=p.client
    where (now() at time zone 'Europe/Belgrade')::date between p.paid and p.expires
      and (p.expires <= (now() at time zone 'Europe/Belgrade')::date+3
        or p.credits-p.opening_used-(select count(*) from private.studio_sessions s where s.package=p.id and s.status='held')<=1)
      and not exists(select from private.studio_packages later where later.client=p.client and later.expires>p.expires)
  ), recipients as (
    select d.*,m.user_id from due d join public.organization_members m on m.organization_id=d.org
    join public.organizations o on o.id=d.org and o.deleted_at is null
    where m.status='active' and (m.role='owner' or m.user_id=d.account)
  ), sent as (
    insert into private.studio_alerts select key,user_id from recipients on conflict do nothing returning *
  )
  insert into public.notifications(user_id,organization_id,type,payload)
  select r.user_id,r.org,r.kind,jsonb_build_object('studio_org',r.org,'client_name',r.name)
  from recipients r join sent on sent.event_key=r.key and sent.recipient=r.user_id;
$$;
revoke all on function private.studio_reminders() from public,anon,authenticated;
select cron.schedule('slawka-reminders','* * * * *','select private.studio_reminders()');
