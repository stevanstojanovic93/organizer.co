begin;

create table private.slawka (
  org uuid primary key references public.organizations on delete cascade,
  singleton boolean unique not null default true check (singleton),
  discount integer not null default 0 check (discount in (0,10,15)),
  capacity integer not null default 1 check (capacity between 1 and 100)
);
create table private.studio_clients (
  id uuid primary key default gen_random_uuid(),
  org uuid not null references private.slawka on delete cascade,
  name text not null check (length(trim(name)) > 0),
  phone text not null check (length(trim(phone)) > 0),
  note text not null default '',
  account uuid references auth.users on delete set null,
  invitation uuid unique references public.invitations on delete set null,
  unique(org, account)
);
create table private.studio_prices (
  client uuid references private.studio_clients on delete cascade,
  credits integer check (credits in (1,8,12)),
  price integer not null check (price >= 0),
  primary key(client,credits)
);
create table private.studio_packages (
  id uuid primary key,
  client uuid not null references private.studio_clients on delete cascade,
  credits integer not null check (credits in (1,8,12)),
  opening_used integer not null default 0 check (opening_used between 0 and credits),
  price integer not null check(price >= 0),
  paid date not null,
  expires date not null check(expires > paid)
);
create table private.studio_sessions (
  id uuid primary key default gen_random_uuid(),
  package uuid not null references private.studio_packages on delete cascade,
  starts timestamptz not null,
  minutes integer not null check(minutes between 1 and 480),
  note text not null default '',
  status text not null default 'booked' check(status in ('booked','held','cancelled'))
);
create index on private.studio_packages(client);
create index on private.studio_sessions(package);
create index on private.studio_sessions(starts) where status='booked';
create table private.studio_alerts (
  event_key text not null, recipient uuid not null references auth.users on delete cascade,
  primary key(event_key,recipient)
);
alter table private.slawka enable row level security;
alter table private.studio_clients enable row level security;
alter table private.studio_prices enable row level security;
alter table private.studio_packages enable row level security;
alter table private.studio_sessions enable row level security;
alter table private.studio_alerts enable row level security;
revoke all on private.slawka, private.studio_clients, private.studio_prices, private.studio_packages, private.studio_sessions, private.studio_alerts from public, anon, authenticated;

create function public.create_slawka(owner_email text) returns uuid
language plpgsql security definer set search_path='' as $$
declare owner_id uuid; org_id uuid;
begin
  if not public.is_superowner() then perform private.deny('superowner required'); end if;
  select id into strict owner_id from auth.users where lower(email)=lower(trim(owner_email));
  insert into public.organizations(name,slug,created_by,is_listed)
    values ('SLAWKA','slawka',owner_id,false) returning id into org_id;
  insert into private.slawka(org) values(org_id);
  insert into public.organization_members(organization_id,user_id,role,status)
    values(org_id,owner_id,'owner','active');
  perform private.audit(org_id,'studio.created','organization',org_id,null,null);
  return org_id;
end $$;

create function private.studio_link_invitation() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  update private.studio_clients set account=auth.uid(), invitation=null
    where invitation=new.id and org=new.organization_id and account is null;
  return new;
end $$;
create trigger studio_link after update of accepted_at on public.invitations
for each row when (old.accepted_at is null and new.accepted_at is not null)
execute function private.studio_link_invitation();

create function public.studio_snapshot(p_org uuid) returns jsonb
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
    'clients',coalesce((select jsonb_agg(jsonb_build_object('id',id,'name',name,'phone',phone,'note',case when manager then note end,'linked',account is not null) order by name) from clients),'[]'),
    'prices',coalesce((select jsonb_agg(to_jsonb(pr)) from private.studio_prices pr join clients c on c.id=pr.client where c.manager),'[]'),
    'packages',coalesce((select jsonb_agg(to_jsonb(p) order by paid desc) from packages p),'[]'),
    'sessions',coalesce((select jsonb_agg(to_jsonb(s) - 'note' || jsonb_build_object('note',case when a.manager then s.note end) order by starts) from private.studio_sessions s join packages p on p.id=s.package),'[]'))
  from access a;
$$;

create function public.studio_change(p_org uuid, action text, args jsonb) returns text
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
    delete from private.studio_prices where client=client_id and studio_prices.credits=(args->>'credits')::int;
    if args->>'price' is not null then insert into private.studio_prices values(client_id,credits,(args->>'price')::int); end if;
  when 'payment' then
    select price into amount from private.studio_prices pr where pr.client=client_id and pr.credits=(args->>'credits')::int;
    amount:=coalesce(amount,(case credits when 1 then 1800 when 8 then 11000 when 12 then 13000 end)*(100-studio.discount)/100);
    insert into private.studio_packages values((args->>'id')::uuid,client_id,credits,coalesce((args->>'opening_used')::int,0),amount,(args->>'paid')::date,(args->>'expires')::date)
    on conflict(id) do nothing;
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
revoke all on function public.create_slawka(text),public.studio_change(uuid,text,jsonb),public.studio_snapshot(uuid) from public,anon;
grant execute on function public.create_slawka(text),public.studio_change(uuid,text,jsonb),public.studio_snapshot(uuid) to authenticated;
commit;
