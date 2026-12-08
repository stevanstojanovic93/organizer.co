alter table private.studio_clients add column single_repetitions integer not null default 1
  check (single_repetitions between 1 and 52);
alter table private.studio_packages add column single_renewal_index integer not null default 1
  check (single_renewal_index between 1 and 52);

update private.studio_clients set auto_renew=false where package_credits=1;

create function private.disable_single_studio_renewal()
returns trigger language plpgsql set search_path='' as $$
begin
  if new.package_credits=1 and new.single_repetitions=1 then
    new.auto_renew := false;
  end if;
  return new;
end;
$$;

create trigger disable_single_studio_renewal
before insert or update of package_credits,single_repetitions,auto_renew on private.studio_clients
for each row execute function private.disable_single_studio_renewal();

create or replace function public.studio_snapshot(p_org uuid) returns jsonb
language sql stable security definer set search_path='' as $$
  with access as (
    select s.*, m.role='owner' as manager from private.slawka s
    join public.organizations o on o.id=s.org and o.deleted_at is null
    join public.organization_members m on m.organization_id=s.org and m.user_id=auth.uid() and m.status='active'
    where s.org=p_org
  ), clients as (
    select c.*, a.manager, p.avatar_path
    from private.studio_clients c join access a on a.org=c.org
    left join public.profiles p on p.id=c.account
    where a.manager or (c.archived_at is null and c.account=auth.uid())
  ), packages as (
    select p.*, r.renewal_on, case
      when p.owner_reminder_last_session is not distinct from r.last_session_on
      then coalesce(p.owner_reminder_on,r.renewal_on) else r.renewal_on end as reminder_on
    from private.studio_packages p join clients c on c.id=p.client
    cross join lateral private.studio_package_renewal(p) r
  )
  select jsonb_build_object('manager',a.manager,'capacity',a.capacity,'discount',a.discount,'reminder_minutes',a.reminder_minutes,
    'clients',coalesce((select jsonb_agg(jsonb_build_object('id',id,'name',name,'phone',phone,'color',color,'auto_renew',auto_renew,'single_repetitions',case when manager then single_repetitions end,'note',case when manager then note end,'linked',account is not null,'avatar_path',avatar_path,'archived',archived_at is not null,'package_credits',case when manager then package_credits end) order by name) from clients),'[]'),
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
  dates timestamptz[]; arrival timestamptz; duration int; used int; renewal_enabled boolean;
begin
  select s.* into strict studio from private.slawka s join public.organizations o on o.id=s.org
    join public.organization_members m on m.organization_id=s.org
    where s.org=p_org and o.deleted_at is null and m.user_id=auth.uid() and m.status='active' and m.role='owner'
    for update of s;
  if action='settings' then
    update private.slawka set reminder_minutes=coalesce((args->>'reminder_minutes')::int,studio.reminder_minutes), discount=(args->>'discount')::int,capacity=(args->>'capacity')::int where org=p_org;
    return null;
  end if;
  if action = 'session_note' then
    update private.studio_sessions s set note=trim(args->>'note')
    where s.id=(args->>'session')::uuid and s.status='booked'
      and s.starts>now() and trim(s.note)='' and length(trim(args->>'note')) between 1 and 2000
      and (s.org=p_org or exists (
        select from private.studio_packages p join private.studio_clients c on c.id=p.client
        where p.id=s.package and c.org=p_org
      ));
    if not found then raise exception 'invalid session note'; end if;
    return null;
  end if;
  if action in ('book','move','standalone_book','standalone_move') and args->>'color' is not null then
    update private.studio_clients set color=args->>'color' where org=p_org and id=client_id and archived_at is null;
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
        select 1 from private.studio_clients c where c.id = client_id and c.org = p_org and c.archived_at is null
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
  if not exists(select from private.studio_clients where id=client_id and org=p_org and archived_at is null) then raise exception 'invalid client'; end if;
  case action
  when 'client' then
    update private.studio_clients set name=trim(args->>'name'),phone=trim(args->>'phone'),note=coalesce(args->>'note','') where id=client_id;
  when 'invite' then
    if exists(select from private.studio_clients where id=client_id and account is not null) then raise exception 'already linked'; end if;
    token:=public.create_invitation(p_org,args->>'email','member');
    update private.studio_clients set invitation=(select id from public.invitations where token_hash=encode(extensions.digest(token,'sha256'),'hex')) where id=client_id;
    return token;
  when 'price' then
    update private.studio_clients set package_credits=credits,
      single_repetitions=coalesce((args->>'single_repetitions')::int,single_repetitions),
      auto_renew=coalesce((args->>'auto_renew')::boolean,auto_renew)
    where id=client_id;
    delete from private.studio_prices where client=client_id and studio_prices.credits=(args->>'credits')::int;
    if args->>'price' is not null then insert into private.studio_prices values(client_id,credits,(args->>'price')::int); end if;
  when 'payment' then
    select price into amount from private.studio_prices pr where pr.client=client_id and pr.credits=(args->>'credits')::int;
    amount:=coalesce((args->>'price')::int,amount,(case credits when 1 then 1800 when 8 then 11000 when 12 then 13000 end)*(100-studio.discount)/100);
    insert into private.studio_packages(id,client,credits,opening_used,price,paid,expires,planned_renewal_on)
    values((args->>'id')::uuid,client_id,credits,coalesce((args->>'opening_used')::int,0),amount,(args->>'paid')::date,(args->>'expires')::date,(args->>'planned_renewal_on')::date)
    on conflict(id) do nothing;
    if found then
      if args->>'price' is not null then
        insert into private.studio_prices values(client_id,credits,amount)
        on conflict on constraint studio_prices_pkey do update set price=excluded.price;
      end if;
      update private.studio_clients set package_credits = credits where id = client_id;
    end if;
  when 'renewal_reminder' then
    update private.studio_packages set owner_reminder_on=(args->>'date')::date,
      owner_reminder_last_session=(select r.last_session_on from private.studio_package_renewal(studio_packages) r)
    where id=(args->>'id')::uuid and client=client_id;
    if not found then raise exception 'invalid package'; end if;
  when 'set_auto_renew' then
    update private.studio_clients set auto_renew=(args->>'enabled')::boolean
    where id=client_id returning auto_renew into renewal_enabled;
    if renewal_enabled then
      insert into private.studio_packages(id,client,credits,opening_used,price,paid,expires,single_renewal_index)
      select gen_random_uuid(),client_id,p.credits,0,p.price,local_day,
        private.studio_default_renewal_on(local_day,p.credits)+1,
        case when p.credits=1 then p.single_renewal_index+1 else 1 end
      from (select * from private.studio_packages where client=client_id order by paid desc,expires desc,id limit 1) p
      cross join (select (now() at time zone 'Europe/Belgrade')::date as local_day) d
      where p.expires <= local_day and (p.credits<>1 or p.single_renewal_index < (
        select c.single_repetitions from private.studio_clients c where c.id=client_id
      ));
    end if;
  when 'edit_payment' then
    select * into strict pkg from private.studio_packages where id=(args->>'id')::uuid and client=client_id;
    if (select count(*) from private.studio_sessions where package=pkg.id and status<>'cancelled')
      + (args->>'opening_used')::int > credits then raise exception 'insufficient credits'; end if;
    if exists(select from private.studio_sessions where package=pkg.id and status<>'cancelled'
      and (starts at time zone 'Europe/Belgrade')::date not between (args->>'paid')::date and (args->>'expires')::date-1)
    then raise exception 'outside package'; end if;
    update private.studio_packages set credits=(args->>'credits')::int, price=(args->>'price')::int,
      paid=(args->>'paid')::date, expires=(args->>'expires')::date, opening_used=(args->>'opening_used')::int,
      planned_renewal_on=case when args ? 'planned_renewal_on' then (args->>'planned_renewal_on')::date else pkg.planned_renewal_on end
      where id=pkg.id;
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
  -- Use the same studio lock as purchases, edits and renewal preference changes.
  select org from private.slawka order by org for update;
  with due as (
    select 'owner-renewal/' || p.id::text as event_key, m.user_id, c.org, c.name
    from private.studio_packages p
    join private.studio_clients c on c.id=p.client and c.archived_at is null
    join public.organizations o on o.id=c.org and o.deleted_at is null
    join public.organization_members m on m.organization_id=c.org and m.status='active' and m.role='owner'
    cross join lateral private.studio_package_renewal(p) r
    cross join lateral (select case
      when p.owner_reminder_last_session is not distinct from r.last_session_on
      then coalesce(p.owner_reminder_on,r.renewal_on) else r.renewal_on end as due_on) reminder
    where (greatest(p.expires,r.renewal_on) >= (now() at time zone 'Europe/Belgrade')::date or p.owner_reminder_on is not null)
      and reminder.due_on <= (now() at time zone 'Europe/Belgrade')::date
      and (p.owner_reminder_on is not null or not exists (
        select from private.studio_packages later where later.client=p.client and (later.paid,later.expires)>(p.paid,p.expires)
      ))
  ), sent as (
    insert into private.studio_alerts select event_key,user_id from due on conflict do nothing returning *
  )
  insert into public.notifications(user_id,organization_id,type,payload)
  select d.user_id,d.org,'studio_renewal',jsonb_build_object('studio_org',d.org,'client_name',d.name)
  from due d join sent s on s.event_key=d.event_key and s.recipient=d.user_id;

  insert into private.studio_packages(id,client,credits,opening_used,price,paid,expires,single_renewal_index)
  select gen_random_uuid(),c.id,p.credits,0,p.price,greatest(r.renewal_on,p.paid+1),
    private.studio_default_renewal_on(greatest(r.renewal_on,p.paid+1),p.credits)+1,
    case when p.credits=1 then p.single_renewal_index+1 else 1 end
  from private.studio_clients c
  join public.organizations o on o.id=c.org and o.deleted_at is null
  cross join lateral (
    select pack.* from private.studio_packages pack where pack.client=c.id
    order by pack.paid desc, pack.expires desc, pack.id limit 1
  ) p
  cross join lateral private.studio_package_renewal(p) r
  where c.auto_renew and c.archived_at is null
    and (p.credits<>1 or p.single_renewal_index<c.single_repetitions)
    and greatest(r.renewal_on,p.paid+1) <= (now() at time zone 'Europe/Belgrade')::date
    and coalesce(r.last_session_ends <= now(), true);

  update private.studio_sessions set status='held'
  where status='booked' and starts <= now() and starts + make_interval(mins => minutes) <= now();

  with due as (
    select concat(s.id,'/',extract(epoch from s.starts)) as key, 'studio_upcoming' as kind,
      coalesce(s.org,c.org) as org, coalesce(s.trial_name,c.name) as name, c.account
    from private.studio_sessions s
    left join private.studio_packages p on p.id=s.package
    left join private.studio_clients c on c.id=coalesce(s.client,p.client)
    join private.slawka studio on studio.org=coalesce(s.org,c.org)
    where c.archived_at is null and s.status='booked' and s.starts>now() and s.starts<=now()+make_interval(mins => studio.reminder_minutes)
    union all
    select p.id::text, 'studio_renewal', c.org,c.name,c.account
    from private.studio_packages p join private.studio_clients c on c.id=p.client
    where c.archived_at is null and c.account is not null and (now() at time zone 'Europe/Belgrade')::date between p.paid and p.expires
      and (p.expires <= (now() at time zone 'Europe/Belgrade')::date+3
        or p.credits-p.opening_used-(select count(*) from private.studio_sessions s where s.package=p.id and s.status='held')<=1)
      and not exists(select from private.studio_packages later where later.client=p.client and (later.paid,later.expires)>(p.paid,p.expires))
  ), recipients as (
    select d.*, m.user_id, m.role, o.name as organization_name from due d join public.organization_members m on m.organization_id=d.org
    join public.organizations o on o.id=d.org and o.deleted_at is null
    where m.status='active' and ((d.kind='studio_upcoming' and m.role='owner') or (m.user_id=d.account and (d.kind<>'studio_renewal' or m.role<>'owner')))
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

create or replace function public.save_studio_member_and_package(p_org uuid, p_args jsonb)
returns void
language plpgsql security invoker set search_path = ''
as $$
begin
  if p_args->>'client' is null then
    raise exception 'Studio member is required' using errcode = '22023';
  end if;

  perform public.studio_change(p_org, 'client', p_args);
  perform public.studio_change(p_org, 'price', p_args);
  if p_args ? 'reminder_package' then
    perform public.studio_change(p_org, 'renewal_reminder', jsonb_build_object(
      'client',p_args->>'client','id',p_args->>'reminder_package','date',p_args->>'reminder_date'
    ));
  end if;
end;
$$;
