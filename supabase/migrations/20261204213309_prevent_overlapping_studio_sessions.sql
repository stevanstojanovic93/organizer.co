create function private.prevent_overlapping_studio_sessions()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  studio_org uuid;
begin
  if new.status <> 'booked' then return new; end if;
  if tg_op = 'UPDATE' and old.status = 'booked'
    and (new.package, new.starts, new.minutes) is not distinct from (old.package, old.starts, old.minutes)
  then
    return new;
  end if;

  select c.org into strict studio_org
  from private.studio_packages p join private.studio_clients c on c.id = p.client
  where p.id = new.package;

  -- Share the existing studio_change lock so concurrent writes cannot book the same time.
  perform 1 from private.slawka where org = studio_org for update;

  if exists (
    select 1
    from private.studio_sessions s
    join private.studio_packages p on p.id = s.package
    join private.studio_clients c on c.id = p.client
    where c.org = studio_org and s.id <> new.id and s.status <> 'cancelled'
      and s.starts < new.starts + make_interval(mins => new.minutes)
      and s.starts + make_interval(mins => s.minutes) > new.starts
  ) then
    raise exception 'studio full';
  end if;

  return new;
end;
$$;

revoke execute on function private.prevent_overlapping_studio_sessions() from public, anon, authenticated;
create trigger prevent_overlapping_studio_sessions
before insert or update of package, starts, minutes, status on private.studio_sessions
for each row execute function private.prevent_overlapping_studio_sessions();
