alter table private.studio_clients add column account_deleted boolean not null default false;

-- The Auth foreign key clears account when the linked user is deleted.
create function private.track_studio_client_account() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.account_deleted := new.account is null;
  return new;
end;
$$;

create trigger track_studio_client_account
before update of account on private.studio_clients
for each row when (old.account is distinct from new.account)
execute function private.track_studio_client_account();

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
    'clients',coalesce((select jsonb_agg(jsonb_build_object('id',id,'name',name,'phone',phone,'color',color,'auto_renew',auto_renew,'single_repetitions',case when manager then single_repetitions end,'note',case when manager then note end,'linked',account is not null,'account_deleted',account_deleted,'pending_invitation_email',pending_invitation_email,'avatar_path',avatar_path,'archived',archived_at is not null,'package_credits',case when manager then package_credits end) order by name) from clients),'[]'),
    'prices',coalesce((select jsonb_agg(to_jsonb(pr)) from private.studio_prices pr join clients c on c.id=pr.client where c.manager),'[]'),
    'packages',coalesce((select jsonb_agg(to_jsonb(p) order by paid desc) from packages p),'[]'),
    'sessions',coalesce((select jsonb_agg(to_jsonb(s) - 'note' || jsonb_build_object('note',case when a.manager then s.note end) order by starts) from private.studio_sessions s where s.package in (select id from packages) or (s.org=a.org and (a.manager or s.client in (select id from clients)))),'[]'))
  from access a;
$$;
