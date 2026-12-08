create function public.studio_chat_subjects(p_threads uuid[])
returns table (id uuid, title text, avatar_path text, logo_path text)
language sql stable security definer set search_path = ''
as $$
  select d.id,
    case when sc.account = auth.uid() then o.name else sc.name end,
    case when d.owner_id = auth.uid() then p.avatar_path end,
    case when sc.account = auth.uid() then o.logo_path end
  from private.studio_direct_threads d
  join private.studio_clients sc on sc.id = d.client_id and sc.archived_at is null
  join public.organizations o on o.id = sc.org and o.deleted_at is null
  join public.conversations c on c.subject_id = d.id and c.kind = 'studio_direct'
  left join public.profiles p on p.id = sc.account
  where d.id = any(p_threads)
    and auth.uid() in (d.owner_id, sc.account)
    and public.is_conversation_member(c.id);
$$;

revoke execute on function public.studio_chat_subjects(uuid[]) from public, anon;
grant execute on function public.studio_chat_subjects(uuid[]) to authenticated;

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
    select p.* from private.studio_packages p join clients c on c.id=p.client
  )
  select jsonb_build_object('manager',a.manager,'capacity',a.capacity,'discount',a.discount,
    'clients',coalesce((select jsonb_agg(jsonb_build_object('id',id,'name',name,'phone',phone,'note',case when manager then note end,'linked',account is not null,'avatar_path',avatar_path,'archived',archived_at is not null,'package_credits',case when manager then package_credits end) order by name) from clients),'[]'),
    'prices',coalesce((select jsonb_agg(to_jsonb(pr)) from private.studio_prices pr join clients c on c.id=pr.client where c.manager),'[]'),
    'packages',coalesce((select jsonb_agg(to_jsonb(p) order by paid desc) from packages p),'[]'),
    'sessions',coalesce((select jsonb_agg(to_jsonb(s) - 'note' || jsonb_build_object('note',case when a.manager then s.note end) order by starts) from private.studio_sessions s where s.package in (select id from packages) or (s.org=a.org and (a.manager or s.client in (select id from clients)))),'[]'))
  from access a;
$$;
