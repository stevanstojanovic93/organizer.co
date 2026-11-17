-- Makes the person given in PILOT_OWNER_EMAIL the owner of the pilot organization.
-- Run by scripts/seed.sh with: psql -v owner_email="$PILOT_OWNER_EMAIL"
-- The person must have signed in once (so their auth user exists); re-run the seed after.

select set_config('seed.owner_email', lower(:'owner_email'), false) \g /dev/null

do $$
declare
  owner_email text := current_setting('seed.owner_email', true);
  owner_id uuid;
  org uuid;
begin
  if coalesce(owner_email, '') = '' then
    raise notice 'PILOT_OWNER_EMAIL not set; skipping owner bootstrap.';
    return;
  end if;
  select id into org from public.organizations where slug = 'transperfect';
  select id into owner_id from auth.users where lower(email) = owner_email;
  if owner_id is null then
    raise notice 'No user with email % yet; sign in once, then re-run the seed.', owner_email;
    return;
  end if;
  insert into public.organization_members (organization_id, user_id, role, status)
  values (org, owner_id, 'owner', 'active')
  on conflict (organization_id, user_id) do update set role = 'owner', status = 'active';
  insert into public.audit_log (organization_id, actor_id, action, subject_type, subject_id, after)
  values (org, null, 'member.owner_bootstrapped', 'user', owner_id, jsonb_build_object('source', 'seed'));
  raise notice 'Owner set for TransPerfect.';
end;
$$;
