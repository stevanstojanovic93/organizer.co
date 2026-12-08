create function public.edit_studio_session_note(
  p_org uuid, p_session uuid, p_note text, p_expected_note text
) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from private.slawka studio
  join public.organizations org on org.id=studio.org and org.deleted_at is null
  join public.organization_members member on member.organization_id=studio.org
  where studio.org=p_org and member.user_id=auth.uid()
    and member.status='active' and member.role='owner'
  for update of studio;
  if not found then
    raise exception 'studio owner required' using errcode='42501';
  end if;

  if p_note is null or length(trim(p_note)) > 2000 then
    raise exception 'invalid session note' using errcode='22023';
  end if;

  update private.studio_sessions session
  set note=trim(p_note)
  where session.id=p_session and session.status='booked'
    and session.note in (p_expected_note, trim(p_note))
    and (session.org=p_org or exists (
      select from private.studio_packages package
      join private.studio_clients client on client.id=package.client
      where package.id=session.package and client.org=p_org
    ));

  if not found then
    raise exception 'session note unavailable or changed';
  end if;
end;
$$;

revoke all on function public.edit_studio_session_note(uuid,uuid,text,text) from public, anon;
grant execute on function public.edit_studio_session_note(uuid,uuid,text,text) to authenticated;
