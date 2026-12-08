alter table private.studio_sessions add column repeat_group uuid;
alter table private.studio_repeat_decisions drop constraint studio_repeat_decisions_package_fkey;
alter table private.studio_repeat_decisions rename column package to source;

create index studio_sessions_standalone_client_idx on private.studio_sessions(client, starts)
where client is not null and status in ('booked', 'held');

create or replace function private.studio_repeat_candidates(p_org uuid default null)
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
    and p.credits in (1, 8, 12)
    and p.opening_used + attendance.allocated = p.credits
    and attendance.all_held and attendance.last_end <= now()
    and not exists (select from private.studio_repeat_decisions d where d.source = p.id)
    and not exists (
      select from private.studio_sessions s
      join private.studio_repeat_decisions d on d.source = coalesce(s.repeat_group, s.id)
      where s.package = p.id and s.status = 'held'
    )
    and not exists (
      select from private.studio_packages newer
      where newer.client = p.client and (newer.paid, newer.expires, newer.id) > (p.paid, p.expires, p.id)
        and (newer.opening_used > 0 or exists (
          select from private.studio_sessions s where s.package = newer.id and s.status in ('booked', 'held')
        ))
    )
    and not exists (
      select from private.studio_sessions s
      where s.org = c.org and s.client = c.id and s.status in ('booked', 'held')
        and s.starts >= attendance.last_end
    )
  union all
  select series.source, c.org, c.id, c.name, series.credits, series.last_end
  from private.studio_clients c
  join public.organizations o on o.id = c.org and o.deleted_at is null
  cross join lateral (
    select coalesce(s.repeat_group, s.id) as source, count(*)::integer as credits,
      max(s.starts) as last_start, max(s.starts + make_interval(mins => s.minutes)) as last_end
    from private.studio_sessions s
    where s.client = c.id and s.org = c.org
    group by coalesce(s.repeat_group, s.id)
    having bool_and(s.status = 'held') and count(*) in (1, 8, 12)
  ) series
  where c.archived_at is null and (p_org is null or c.org = p_org) and series.last_end <= now()
    and not exists (select from private.studio_repeat_decisions d where d.source = series.source)
    and not exists (
      select from private.studio_sessions s
      where s.client = c.id and s.org = c.org and s.status in ('booked', 'held') and s.starts > series.last_start
    )
    and not exists (
      select from private.studio_packages p
      join private.studio_sessions s on s.package = p.id and s.status in ('booked', 'held')
      where p.client = c.id and (s.starts > series.last_start or s.repeat_group = series.source)
    );
$$;


create function private.studio_record_training_payment(
  p_client uuid, p_credits integer, p_first date, p_last date
) returns uuid language plpgsql set search_path = '' as $$
declare
  payment_id uuid := gen_random_uuid();
  amount integer;
  renewal date := greatest(private.studio_default_renewal_on(p_first, p_credits), p_last);
begin
  select p.price into amount
  from private.studio_packages p
  where p.client = p_client and p.credits = p_credits
  order by p.paid desc, p.expires desc, p.id limit 1;

  if amount is null then
    select coalesce(pr.price, (case p_credits when 1 then 1800 when 8 then 11000 when 12 then 13000 end)
      * (100 - s.discount) / 100) into strict amount
    from private.studio_clients c join private.slawka s on s.org = c.org
    left join private.studio_prices pr on pr.client = c.id and pr.credits = p_credits
    where c.id = p_client;
  end if;

  insert into private.studio_packages(id, client, credits, price, paid, expires, planned_renewal_on)
  values (payment_id, p_client, p_credits, amount, p_first, renewal + 1, renewal);
  return payment_id;
end;
$$;

drop function public.answer_studio_repeat_offer(uuid, uuid, boolean);

create function public.answer_studio_repeat_offer(
  p_org uuid, p_package uuid, p_accept boolean, p_record_payment boolean default false
)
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
  new_group uuid;
  target_id uuid;
  first_day date;
  last_day date;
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
    from private.studio_packages newer
    left join private.studio_packages source on source.id = p_package
    where newer.client = offer.client_id and newer.credits = offer.credits and newer.opening_used = 0
      and case when source.id is not null
        then (newer.paid, newer.expires, newer.id) > (source.paid, source.expires, source.id)
        else newer.expires > (offer.last_end at time zone 'Europe/Belgrade')::date end
      and not exists (
        select from private.studio_sessions s where s.package = newer.id and s.status in ('booked', 'held')
      )
    order by newer.paid, newer.expires, newer.id
    limit 1;

    -- Repeat the spacing of the original sessions in whole local weeks.
    -- Local timestamps keep the same clock time across daylight saving changes.
    select min(s.starts at time zone 'Europe/Belgrade'),
      make_interval(weeks => 1 + floor(extract(epoch from max(s.starts at time zone 'Europe/Belgrade')
        - min(s.starts at time zone 'Europe/Belgrade')) / 604800)::integer)
    into first_start, cycle_length
    from private.studio_sessions s
    where s.status = 'held' and (
        s.package = p_package
        or (s.package is null and s.org = p_org and s.client = offer.client_id
          and coalesce(s.repeat_group, s.id) = p_package)
      );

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
      where s.status = 'held' and (
        s.package = p_package
        or (s.package is null and s.org = p_org and s.client = offer.client_id
          and coalesce(s.repeat_group, s.id) = p_package)
      )
        and (s.starts at time zone 'Europe/Belgrade') + n * cycle_length > cutoff
      order by starts, s.id
      limit offer.credits
    ) next_slot;

    target_id := target.id;
    if target_id is null and p_record_payment then
      select min(x.starts)::date, max(x.starts)::date into first_day, last_day
      from jsonb_to_recordset(next_slots) as x(starts timestamp);
      target_id := private.studio_record_training_payment(offer.client_id, offer.credits, first_day, last_day);
    elsif target_id is null then
      new_group := gen_random_uuid();
    end if;

    -- Reuse booking checks and notifications. Any conflict rolls back the entire series.
    for slot in select * from jsonb_to_recordset(next_slots) as x(starts timestamp, minutes integer)
    loop
      perform public.studio_change(
        p_org,
        case when target_id is null then 'standalone_book' else 'book' end,
        jsonb_build_object('client', offer.client_id, 'package', target_id,
          'starts', jsonb_build_array(slot.starts), 'minutes', slot.minutes)
      );
      if new_group is not null then
        update private.studio_sessions s set repeat_group = new_group
        where s.org = p_org and s.client = offer.client_id and s.status = 'booked'
          and s.starts = slot.starts at time zone 'Europe/Belgrade';
      end if;
    end loop;
  end if;

  insert into private.studio_repeat_decisions(source) values (p_package);
  return true;
end;
$$;

create function public.mark_studio_sessions_paid(
  p_org uuid, p_client uuid, p_sessions uuid[], p_credits integer
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  payment_id uuid;
  first_day date;
  last_day date;
  selected_count integer;
begin
  perform 1
  from private.slawka s
  join public.organizations o on o.id = s.org and o.deleted_at is null
  join public.organization_members m on m.organization_id = s.org
  where s.org = p_org and m.user_id = auth.uid()
    and m.status = 'active' and m.role = 'owner'
  for update of s;
  if not found then
    raise exception 'studio owner required' using errcode = '42501';
  end if;

  if p_credits is null or p_credits not in (1, 8, 12)
    or coalesce(cardinality(p_sessions), 0) not between 1 and p_credits
    or not exists (
      select from private.studio_clients c where c.id = p_client and c.org = p_org and c.archived_at is null
    ) then raise exception 'invalid session selection'; end if;

  select count(*), min((s.starts at time zone 'Europe/Belgrade')::date),
    max((s.starts at time zone 'Europe/Belgrade')::date)
  into selected_count, first_day, last_day
  from private.studio_sessions s
  where s.id = any(p_sessions) and s.client = p_client and s.org = p_org
    and s.package is null and s.status in ('booked', 'held');
  if selected_count <> cardinality(p_sessions) then
    raise exception 'invalid session selection';
  end if;

  select p.id into payment_id
  from private.studio_packages p
  where p.client = p_client and p.credits = p_credits and p.paid <= first_day and p.expires > last_day
    and p.credits - p.opening_used - (
      select count(*) from private.studio_sessions s where s.package = p.id and s.status in ('booked', 'held')
    ) >= selected_count
  order by p.paid desc, p.expires desc, p.id limit 1;

  if payment_id is null then
    payment_id := private.studio_record_training_payment(p_client, p_credits, first_day, last_day);
  end if;

  update private.studio_sessions
  set package = payment_id, org = null, client = null
  where id = any(p_sessions);
  return payment_id;
end;
$$;

revoke execute on function private.studio_record_training_payment(uuid, integer, date, date),
  public.answer_studio_repeat_offer(uuid, uuid, boolean, boolean),
  public.mark_studio_sessions_paid(uuid, uuid, uuid[], integer) from public, anon, authenticated;
grant execute on function public.answer_studio_repeat_offer(uuid, uuid, boolean, boolean),
  public.mark_studio_sessions_paid(uuid, uuid, uuid[], integer) to authenticated;
