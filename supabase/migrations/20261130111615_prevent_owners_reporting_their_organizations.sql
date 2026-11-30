create function private.check_organization_report() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.subject_id <> new.organization_id then
    perform private.deny('organization report subject does not match its organization');
  end if;

  if public.has_org_role(new.organization_id, array['owner']::public.org_role[]) then
    perform private.deny('owners cannot report their own organization');
  end if;

  return new;
end;
$$;

revoke execute on function private.check_organization_report() from public, anon, authenticated;

create trigger check_organization_report before insert on public.reports
  for each row when (new.subject_type = 'organization')
  execute function private.check_organization_report();
