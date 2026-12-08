create table private.studio_repeat_decisions (
  package uuid primary key references private.studio_packages on delete cascade
);

alter table private.studio_repeat_decisions enable row level security;

create function private.studio_repeat_candidates(p_org uuid default null)
returns table(package_id uuid, org uuid, client_id uuid, client_name text, credits integer, last_end timestamptz)
language sql stable set search_path = '' as $$
  select p.id, c.org, c.id, c.name, p.credits, attendance.last_end
  from private.studio_packages p
  join private.studio_clients c on c.id = p.client and c.archived_at is null
  join public.organizations o on o.id = c.org and o.deleted_at is null
  cross join lateral (
    select count(*) as allocated, bool_and(s.status = 'held') as all_held,
      max(s.starts + make_interval(mins => s.minutes)) as last_end
    from private.studio_sessions s
    where s.package = p.id and s.status in ('booked', 'held')
  ) attendance
  where (p_org is null or c.org = p_org)
    and p.credits in (8, 12)
    and p.opening_used + attendance.allocated = p.credits
    and attendance.all_held and attendance.last_end <= now()
    and not exists (select from private.studio_repeat_decisions d where d.package = p.id)
    and not exists (
      select from private.studio_packages newer
      where newer.client = p.client and (newer.paid, newer.expires, newer.id) > (p.paid, p.expires, p.id)
        and (newer.credits <> p.credits or newer.opening_used > 0 or exists (
          select from private.studio_sessions s where s.package = newer.id and s.status in ('booked', 'held')
        ))
    )
    and not exists (
      select from private.studio_sessions s
      where s.org = c.org and s.client = c.id and s.status in ('booked', 'held')
        and s.starts >= attendance.last_end
    );
$$;

create function public.list_studio_repeat_offers(p_org uuid)
returns table(package_id uuid, client_name text, credits integer)
language sql stable security definer set search_path = '' as $$
  select c.package_id, c.client_name, c.credits
  from private.studio_repeat_candidates(p_org) c
  where exists (
    select from public.organization_members m
    where m.organization_id = c.org and m.user_id = auth.uid() and m.status = 'active' and m.role = 'owner'
  )
  order by c.last_end desc, c.package_id;
$$;

create function public.answer_studio_repeat_offer(p_org uuid, p_package uuid, p_accept boolean)
returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  offer record;
  target private.studio_packages;
  slot record;
  first_start timestamp;
  cycle_length interval;
  cutoff timestamp;
  first_cycle integer;
  next_slots jsonb;
begin
  perform 1
  from private.slawka s
  join public.organizations o on o.id = s.org and o.deleted_at is null
  join public.organization_members m on m.organization_id = s.org
  where s.org = p_org and m.user_id = auth.uid() and m.status = 'active' and m.role = 'owner'
  for update of s;
  if not found then
    raise exception 'studio owner required' using errcode = '42501';
  end if;

  select c.* into offer from private.studio_repeat_candidates(p_org) c where c.package_id = p_package;
  if not found then return false; end if;

  if p_accept then
    select newer.* into target
    from private.studio_packages source
    join private.studio_packages newer on newer.client = source.client
      and (newer.paid, newer.expires, newer.id) > (source.paid, source.expires, source.id)
    where source.id = p_package
    order by newer.paid, newer.expires, newer.id
    limit 1;

    -- Repeat the spacing of the original sessions in whole local weeks.
    -- Local timestamps keep the same clock time across daylight saving changes.
    select min(s.starts at time zone 'Europe/Belgrade'),
      make_interval(weeks => 1 + floor(extract(epoch from max(s.starts at time zone 'Europe/Belgrade')
        - min(s.starts at time zone 'Europe/Belgrade')) / 604800)::integer)
    into first_start, cycle_length
    from private.studio_sessions s
    where s.package = p_package and s.status = 'held';

    cutoff := greatest(now(), offer.last_end) at time zone 'Europe/Belgrade';
    if target.id is not null then
      cutoff := greatest(cutoff, target.paid::timestamp - interval '1 second');
    end if;
    first_cycle := greatest(1, floor(extract(epoch from cutoff - first_start) / extract(epoch from cycle_length))::integer);

    select jsonb_agg(to_jsonb(next_slot) order by next_slot.starts) into next_slots
    from (
      select (s.starts at time zone 'Europe/Belgrade') + n * cycle_length as starts, s.minutes
      from private.studio_sessions s
      cross join generate_series(first_cycle, first_cycle + offer.credits) n
      where s.package = p_package and s.status = 'held'
        and (s.starts at time zone 'Europe/Belgrade') + n * cycle_length > cutoff
      order by starts, s.id
      limit offer.credits
    ) next_slot;

    -- Reuse booking checks and notifications. Any conflict rolls back the entire series.
    for slot in select * from jsonb_to_recordset(next_slots) as x(starts timestamp, minutes integer)
    loop
      perform public.studio_change(
        p_org,
        case when target.id is null then 'standalone_book' else 'book' end,
        jsonb_build_object('client', offer.client_id, 'package', target.id,
          'starts', jsonb_build_array(slot.starts), 'minutes', slot.minutes)
      );
    end loop;
  end if;

  insert into private.studio_repeat_decisions(package) values (p_package);
  return true;
end;
$$;

revoke execute on function private.studio_repeat_candidates(uuid),
  public.list_studio_repeat_offers(uuid), public.answer_studio_repeat_offer(uuid, uuid, boolean)
  from public, anon, authenticated;
grant execute on function public.list_studio_repeat_offers(uuid),
  public.answer_studio_repeat_offer(uuid, uuid, boolean) to authenticated;

alter function private.studio_reminders() rename to studio_standard_reminders;

create function private.studio_reminders()
returns void language sql set search_path = '' as $$
  select private.studio_standard_reminders();

  with due as (
    select 'repeat-schedule/' || c.package_id::text as event_key, m.user_id, c.*
    from private.studio_repeat_candidates() c
    join public.organization_members m on m.organization_id = c.org and m.status = 'active' and m.role = 'owner'
  ), sent as (
    insert into private.studio_alerts(event_key, recipient)
    select event_key, user_id from due on conflict do nothing returning event_key, recipient
  )
  insert into public.notifications(user_id, organization_id, type, payload)
  select d.user_id, d.org, 'studio_repeat_schedule',
    jsonb_build_object('studio_org', d.org, 'client_name', d.client_name,
      'credits', d.credits, 'repeat_package', d.package_id)
  from due d join sent s on s.event_key = d.event_key and s.recipient = d.user_id;
$$;

revoke execute on function private.studio_reminders() from public, anon, authenticated;
