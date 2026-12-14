-- Allow the provisioned private building to share the legacy tenant's display
-- name. Count both organizations so deleting either keeps the name reserved
-- for the other. Run this before the migration that provisions the building.
create or replace function private.sync_organization_name()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  old_name text;
  new_name text;
  remaining integer;
begin
  if tg_op <> 'INSERT' then
    old_name := private.normalize_organization_name(old.name);
  end if;
  if tg_op <> 'DELETE' then
    new_name := private.normalize_organization_name(new.name);
  end if;
  if old_name is not distinct from new_name then
    return null;
  end if;

  if new_name is not null then
    insert into private.organization_name_claims as claims (normalized_name, organization_count)
    values (new_name, 1)
    on conflict (normalized_name) do update
      set organization_count = claims.organization_count + 1
      where tg_op = 'INSERT'
        and new.id = '01a24000-0000-7000-8000-000000000024'
        and not new.is_listed
        and new_name = 'durmitorska 24';
    if not found then
      raise exception using errcode = '23505', message = 'organization_name_taken';
    end if;
  end if;

  if old_name is not null then
    select organization_count into strict remaining
    from private.organization_name_claims
    where normalized_name = old_name
    for update;
    if remaining = 1 then
      delete from private.organization_name_claims where normalized_name = old_name;
    else
      update private.organization_name_claims
      set organization_count = remaining - 1
      where normalized_name = old_name;
    end if;
  end if;

  return null;
end;
$$;
