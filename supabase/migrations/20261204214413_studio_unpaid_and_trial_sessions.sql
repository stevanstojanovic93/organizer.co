alter table private.studio_sessions
  alter column package drop not null,
  add column org uuid references private.slawka on delete cascade,
  add column client uuid references private.studio_clients on delete cascade,
  add column trial_name text,
  add constraint studio_session_booking_kind check (
    (package is not null and org is null and client is null and trial_name is null)
    or (package is null and org is not null and num_nonnulls(client, trial_name) = 1
      and (trial_name is null or length(trim(trial_name)) between 1 and 100))
  );

create index studio_sessions_standalone_org_idx on private.studio_sessions(org, starts) where org is not null;

create or replace function private.prevent_overlapping_studio_sessions()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  studio_org uuid;
begin
  if new.status <> 'booked' then return new; end if;
  if tg_op = 'UPDATE' and old.status = 'booked'
    and (new.package, new.org, new.starts, new.minutes) is not distinct from (old.package, old.org, old.starts, old.minutes)
  then
    return new;
  end if;

  studio_org := new.org;
  if new.package is not null then
  select c.org into strict studio_org
  from private.studio_packages p join private.studio_clients c on c.id = p.client
  where p.id = new.package;
  end if;

  -- Share the existing studio_change lock so concurrent writes cannot book the same time.
  perform 1 from private.slawka where org = studio_org for update;

  if exists (
    select 1
    from private.studio_sessions s
    left join private.studio_packages p on p.id = s.package
    left join private.studio_clients c on c.id = p.client
    where coalesce(s.org, c.org) = studio_org and s.id <> new.id and s.status <> 'cancelled'
      and s.starts < new.starts + make_interval(mins => new.minutes)
      and s.starts + make_interval(mins => s.minutes) > new.starts
  ) then
    raise exception 'studio full';
  end if;

  return new;
end;
$$;

create or replace function public.studio_snapshot(p_org uuid) returns jsonb
language sql stable security definer set search_path='' as $$
  with access as (
    select s.*, m.role='owner' as manager from private.slawka s
    join public.organizations o on o.id=s.org and o.deleted_at is null
    join public.organization_members m on m.organization_id=s.org and m.user_id=auth.uid() and m.status='active'
    where s.org=p_org
  ), clients as (
    select c.*,a.manager from private.studio_clients c join access a on a.org=c.org
    where a.manager or c.account=auth.uid()
  ), packages as (
    select p.* from private.studio_packages p join clients c on c.id=p.client
  )
  select jsonb_build_object('manager',a.manager,'capacity',a.capacity,'discount',a.discount,
    'clients',coalesce((select jsonb_agg(jsonb_build_object('id',id,'name',name,'phone',phone,'note',case when manager then note end,'linked',account is not null,'package_credits',case when manager then package_credits end) order by name) from clients),'[]'),
    'prices',coalesce((select jsonb_agg(to_jsonb(pr)) from private.studio_prices pr join clients c on c.id=pr.client where c.manager),'[]'),
    'packages',coalesce((select jsonb_agg(to_jsonb(p) order by paid desc) from packages p),'[]'),
    'sessions',coalesce((select jsonb_agg(to_jsonb(s) - 'note' || jsonb_build_object('note',case when a.manager then s.note end) order by starts) from private.studio_sessions s where s.package in (select id from packages) or (s.org=a.org and (a.manager or s.client in (select id from clients)))),'[]'))
  from access a;
$$;

create or replace function public.studio_change(p_org uuid, action text, args jsonb) returns text
language plpgsql security definer set search_path='' as $$
declare
  studio private.slawka; client_id uuid := (args->>'client')::uuid;
  pkg private.studio_packages; slot private.studio_sessions;
  credits int := (args->>'credits')::int; amount int; token text;
  dates timestamptz[]; arrival timestamptz; duration int; used int;
begin
  select s.* into strict studio from private.slawka s join public.organizations o on o.id=s.org
    join public.organization_members m on m.organization_id=s.org
    where s.org=p_org and o.deleted_at is null and m.user_id=auth.uid() and m.status='active' and m.role='owner'
    for update of s;
  if action='settings' then
    update private.slawka set discount=(args->>'discount')::int,capacity=(args->>'capacity')::int where org=p_org;
    return null;
  end if;
  if action in ('standalone_book', 'standalone_move', 'standalone_held', 'standalone_cancelled') then
    if action <> 'standalone_book' then
      select * into strict slot from private.studio_sessions
        where id = (args->>'session')::uuid and org = p_org and package is null;
      if slot.status <> 'booked' then raise exception 'invalid status'; end if;
      if action in ('standalone_held', 'standalone_cancelled') then
        update private.studio_sessions set status = substr(action, 12) where id = slot.id;
        return null;
      end if;
    end if;
    select array_agg(value::timestamp at time zone 'Europe/Belgrade') into dates
      from jsonb_array_elements_text(args->'starts');
    if coalesce(cardinality(dates), 0) not between 1 and 52
      or ((action = 'standalone_move' or args->>'trial_name' is not null) and cardinality(dates) <> 1)
    then raise exception 'invalid dates'; end if;
    duration := (args->>'minutes')::int;
    if action = 'standalone_move' then
      update private.studio_sessions
      set starts = dates[1], minutes = duration, note = coalesce(args->>'note', ''),
        trial_name = case when slot.trial_name is not null
          then coalesce(trim(args->>'trial_name'), slot.trial_name) end
      where id = slot.id;
    else
      if client_id is not null and not exists (
        select 1 from private.studio_clients c where c.id = client_id and c.org = p_org
      ) then raise exception 'invalid client'; end if;
      insert into private.studio_sessions(org, client, trial_name, starts, minutes, note)
      select p_org, client_id, nullif(trim(args->>'trial_name'), ''), start_time, duration, coalesce(args->>'note', '')
      from unnest(dates) as start_time;
    end if;
    return null;
  end if;
  if action='client' and client_id is null then
    insert into private.studio_clients(org,name,phone,note) values(p_org,trim(args->>'name'),trim(args->>'phone'),coalesce(args->>'note','')) returning id into client_id;
    return client_id::text;
  end if;
  if not exists(select from private.studio_clients where id=client_id and org=p_org) then raise exception 'invalid client'; end if;
  case action
  when 'client' then
    update private.studio_clients set name=trim(args->>'name'),phone=trim(args->>'phone'),note=coalesce(args->>'note','') where id=client_id;
  when 'invite' then
    if exists(select from private.studio_clients where id=client_id and account is not null) then raise exception 'already linked'; end if;
    token:=public.create_invitation(p_org,args->>'email','member');
    update private.studio_clients set invitation=(select id from public.invitations where token_hash=encode(extensions.digest(token,'sha256'),'hex')) where id=client_id;
    return token;
  when 'price' then
    update private.studio_clients set package_credits = credits where id = client_id;
    delete from private.studio_prices where client=client_id and studio_prices.credits=(args->>'credits')::int;
    if args->>'price' is not null then insert into private.studio_prices values(client_id,credits,(args->>'price')::int); end if;
  when 'payment' then
    select price into amount from private.studio_prices pr where pr.client=client_id and pr.credits=(args->>'credits')::int;
    amount:=coalesce(amount,(case credits when 1 then 1800 when 8 then 11000 when 12 then 13000 end)*(100-studio.discount)/100);
    insert into private.studio_packages values((args->>'id')::uuid,client_id,credits,coalesce((args->>'opening_used')::int,0),amount,(args->>'paid')::date,(args->>'expires')::date)
    on conflict(id) do nothing;
    if found then
      update private.studio_clients set package_credits = credits where id = client_id;
    end if;
  when 'book','move','held','cancelled' then
    select * into strict pkg from private.studio_packages where client=client_id and id=(args->>'package')::uuid;
    if action <> 'book' then
      select * into strict slot from private.studio_sessions where package=pkg.id and id=(args->>'session')::uuid;
      if slot.status=action then return null; end if;
      if slot.status <> 'booked' then raise exception 'invalid status'; end if;
      if action in ('held','cancelled') then
        update private.studio_sessions set status=action where id=slot.id;
        return null;
      end if;
    end if;
    select array_agg(value::timestamp at time zone 'Europe/Belgrade') into dates from jsonb_array_elements_text(args->'starts');
    duration:=(args->>'minutes')::int;
    if coalesce(cardinality(dates),0)=0 or (action='move' and cardinality(dates)<>1) then raise exception 'invalid dates'; end if;
    select count(*)+pkg.opening_used into used from private.studio_sessions where package=pkg.id and status<>'cancelled' and id is distinct from slot.id;
    if used+cardinality(dates)>pkg.credits then raise exception 'insufficient credits'; end if;
    foreach arrival in array dates loop
      if (arrival at time zone 'Europe/Belgrade')::date not between pkg.paid and pkg.expires-1 then raise exception 'outside package'; end if;
      if exists (
        select from private.studio_sessions s join private.studio_packages p on p.id=s.package
        where s.status<>'cancelled' and s.id is distinct from slot.id and p.client=client_id
          and s.starts<arrival+make_interval(mins=>duration) and s.starts+make_interval(mins=>s.minutes)>arrival
      ) then raise exception 'client overlap'; end if;
      if exists (
        with overlapping as (select s.* from private.studio_sessions s
          where s.status<>'cancelled' and s.id is distinct from slot.id and s.starts<arrival+make_interval(mins=>duration)
            and s.starts+make_interval(mins=>s.minutes)>arrival)
        select from (select arrival as moment union select starts from overlapping where starts>arrival) points
        where (select count(*) from overlapping o where o.starts<=moment and o.starts+make_interval(mins=>o.minutes)>moment)>=studio.capacity
      ) then raise exception 'studio full'; end if;
      if action='move' then
        update private.studio_sessions set starts=arrival,minutes=duration,note=coalesce(args->>'note','') where id=slot.id;
      else
        insert into private.studio_sessions(package,starts,minutes,note) values(pkg.id,arrival,duration,coalesce(args->>'note',''));
      end if;
    end loop;
  else raise exception 'unknown operation';
  end case;
  return null;
end $$;

create or replace function private.studio_reminders() returns void
language sql set search_path='' as $$
  with due as (
    select concat(s.id,'/',extract(epoch from s.starts)) as key, 'studio_upcoming' as kind,
      coalesce(s.org,c.org) as org, coalesce(s.trial_name,c.name) as name, null::uuid as account
    from private.studio_sessions s
    left join private.studio_packages p on p.id=s.package
    left join private.studio_clients c on c.id=coalesce(s.client,p.client)
    where s.status='booked' and s.starts>now() and s.starts<=now()+interval '15 minutes'
    union all
    select p.id::text, 'studio_renewal', c.org,c.name,c.account
    from private.studio_packages p join private.studio_clients c on c.id=p.client
    where c.account is not null and (now() at time zone 'Europe/Belgrade')::date between p.paid and p.expires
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
    where c.account is null
      and p.opening_used + completed.held >= p.credits
      and completed.last_ends <= now()
      and not exists (select 1 from private.studio_packages later where later.client = p.client and later.expires > p.expires)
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

create or replace function public.cancel_my_studio_session(p_org uuid, p_session uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.is_active_member(p_org) then
    perform private.deny('studio membership required');
  end if;

  perform 1 from private.slawka where org = p_org for update;
  update private.studio_sessions s
  set status = 'cancelled'
  from private.studio_clients c
  where s.id = p_session and (
      s.client = c.id or exists (select 1 from private.studio_packages p where p.id = s.package and p.client = c.id)
    ) and c.org = p_org and c.account = auth.uid()
    and s.status = 'booked' and s.starts > now();
  if not found then
    perform private.deny('training cannot be cancelled');
  end if;
end;
$$;

revoke execute on function public.cancel_my_studio_session(uuid, uuid) from public, anon;
grant execute on function public.cancel_my_studio_session(uuid, uuid) to authenticated;
