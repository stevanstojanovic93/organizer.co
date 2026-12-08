alter table private.studio_clients add column archived_at timestamptz;

create or replace function public.studio_member_action(p_org uuid, p_client uuid, p_action text)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  client uuid;
  conversation uuid;
  thread uuid;
begin
  perform 1 from public.organizations where id = p_org and deleted_at is null for update;
  if not found or not exists (
    select 1 from public.organization_members where organization_id = p_org
      and user_id = auth.uid() and status = 'active' and role = 'owner'
  ) then perform private.deny('studio owner required'); end if;

  perform 1 from private.slawka where org = p_org for update;
  select account into strict client from private.studio_clients
    where org = p_org and id = p_client and archived_at is null for update;
  if p_action in ('delete', 'delete_confirmed') then
    if p_action = 'delete' and exists (
      select 1 from private.studio_sessions s
      where s.status = 'booked' and s.starts > now()
        and (s.client = p_client or s.package in (select p.id from private.studio_packages p where p.client = p_client))
    ) then
      raise exception 'studio member has upcoming sessions';
    end if;
    update private.studio_sessions s set status = 'cancelled'
      where s.status = 'booked' and s.starts > now()
        and (s.client = p_client or s.package in (select p.id from private.studio_packages p where p.client = p_client));
    delete from public.invitations where id = (
      select invitation from private.studio_clients where id = p_client
    ) and accepted_at is null;
    delete from public.conversations where kind::text = 'studio_direct' and subject_id in (select id from private.studio_direct_threads where client_id = p_client);
    update private.studio_clients
      set archived_at = now(), account = null, invitation = null, phone = '—', note = ''
      where id = p_client;
    return null;
  end if;
  if p_action is distinct from 'chat' or client is null or client = auth.uid() or not exists (
    select 1 from public.organization_members where organization_id = p_org
      and user_id = client and status = 'active'
  ) then perform private.deny('studio chat unavailable'); end if;

  insert into private.studio_direct_threads (client_id, owner_id)
    values (p_client, auth.uid())
    on conflict (client_id, owner_id) do update set owner_id = excluded.owner_id
    returning id into thread;
  insert into public.conversations (organization_id, kind, subject_id)
    values (p_org, 'studio_direct', thread)
    on conflict (kind, subject_id) do update set subject_id = excluded.subject_id
    returning id into conversation;
  delete from public.conversation_members where conversation_id = conversation
    and user_id not in (auth.uid(), client);
  insert into public.conversation_members (conversation_id, user_id)
    values (conversation, auth.uid()), (conversation, client) on conflict do nothing;
  return thread;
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
    where a.manager or (c.archived_at is null and c.account=auth.uid())
  ), packages as (
    select p.* from private.studio_packages p join clients c on c.id=p.client
  )
  select jsonb_build_object('manager',a.manager,'capacity',a.capacity,'discount',a.discount,
    'clients',coalesce((select jsonb_agg(jsonb_build_object('id',id,'name',name,'phone',phone,'note',case when manager then note end,'linked',account is not null,'archived',archived_at is not null,'package_credits',case when manager then package_credits end) order by name) from clients),'[]'),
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
