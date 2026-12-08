create function public.delete_studio_payment(p_org uuid, p_payment uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  payment_client uuid;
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

  select p.client into strict payment_client
  from private.studio_packages p
  join private.studio_clients c on c.id = p.client
  where p.id = p_payment and c.org = p_org and c.archived_at is null
  for update of p;

  update private.studio_sessions
  set package = null, org = p_org, client = payment_client
  where package = p_payment;

  delete from private.studio_packages where id = p_payment;
end;
$$;

revoke execute on function public.delete_studio_payment(uuid, uuid) from public, anon, authenticated;
grant execute on function public.delete_studio_payment(uuid, uuid) to authenticated;
