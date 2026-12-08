create or replace function public.studio_snapshot(p_org uuid) returns jsonb
language sql stable security definer set search_path='' as $$
  with access as (
    select s.*, m.role='owner' as manager from private.slawka s
    join public.organizations o on o.id=s.org and o.deleted_at is null
    join public.organization_members m on m.organization_id=s.org and m.user_id=auth.uid() and m.status='active'
    where s.org=p_org
  ), clients as (
    select c.*, a.manager, p.avatar_path, case when a.manager then i.email end as pending_invitation_email
    from private.studio_clients c join access a on a.org=c.org
    left join public.profiles p on p.id=c.account
    left join public.invitations i on i.id=c.invitation and i.accepted_at is null and i.expires_at > now()
    where a.manager or (c.archived_at is null and c.account=auth.uid())
  ), packages as (
    select p.*, r.renewal_on, case
      when p.owner_reminder_last_session is not distinct from r.last_session_on
      then coalesce(p.owner_reminder_on,r.renewal_on) else r.renewal_on end as reminder_on
    from private.studio_packages p join clients c on c.id=p.client
    cross join lateral private.studio_package_renewal(p) r
  )
  select jsonb_build_object('manager',a.manager,'capacity',a.capacity,'discount',a.discount,'reminder_minutes',a.reminder_minutes,
    'clients',coalesce((select jsonb_agg(jsonb_build_object('id',id,'name',name,'phone',phone,'color',color,'auto_renew',auto_renew,'single_repetitions',case when manager then single_repetitions end,'note',case when manager then note end,'linked',account is not null,'account_id',case when manager then account end,'account_deleted',account_deleted,'pending_invitation_email',pending_invitation_email,'avatar_path',avatar_path,'archived',archived_at is not null,'package_credits',case when manager then package_credits end) order by name) from clients),'[]'),
    'prices',coalesce((select jsonb_agg(to_jsonb(pr)) from private.studio_prices pr join clients c on c.id=pr.client where c.manager),'[]'),
    'packages',coalesce((select jsonb_agg(to_jsonb(p) order by paid desc) from packages p),'[]'),
    'sessions',coalesce((select jsonb_agg(to_jsonb(s) - 'note' || jsonb_build_object('note',case when a.manager then s.note end) order by starts) from private.studio_sessions s where s.package in (select id from packages) or (s.org=a.org and (a.manager or s.client in (select id from clients)))),'[]'))
  from access a;
$$;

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
    if p_action = 'delete' and (exists (
      select 1 from private.studio_sessions s
      where s.status = 'booked' and s.starts > now()
        and (s.client = p_client or s.package in (select p.id from private.studio_packages p where p.client = p_client))
    ) or exists (
      select 1 from private.studio_packages p
      where p.client = p_client and p.price > 0 and p.credits > p.opening_used +
        (select count(*) from private.studio_sessions s where s.package = p.id and s.status = 'held')
    )) then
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
    if client is not null and exists (
      select 1 from public.organization_members where organization_id = p_org and user_id = client
    ) then
      perform public.remove_member(p_org, client);
    end if;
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
