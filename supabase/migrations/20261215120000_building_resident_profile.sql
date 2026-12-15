create table if not exists public.building_resident_profiles (
  organization_id uuid not null check (organization_id = '01a24000-0000-7000-8000-000000000024'),
  user_id uuid not null,
  apartment_number text not null default '' check (char_length(apartment_number) <= 40),
  parking_space_number text not null default '' check (char_length(parking_space_number) <= 40),
  primary key (organization_id, user_id),
  foreign key (organization_id, user_id)
    references public.organization_members (organization_id, user_id) on delete cascade
);

alter table public.building_resident_profiles enable row level security;
revoke all on public.building_resident_profiles from public, anon, authenticated;
grant select on public.building_resident_profiles to authenticated;

drop policy if exists "active residents read their profile" on public.building_resident_profiles;
create policy "active residents read their profile" on public.building_resident_profiles
  for select to authenticated using (
    user_id = (select auth.uid()) and public.is_active_member(organization_id) and exists (
      select 1 from public.organization_members m
      where m.organization_id = building_resident_profiles.organization_id
        and m.user_id = (select auth.uid()) and m.status = 'active'
    )
  );

create or replace function public.update_my_building_resident_profile(
  p_display_name text, p_apartment_number text, p_parking_space_number text
)
returns void language plpgsql security definer set search_path = '' as $$
declare
  resident uuid := auth.uid();
  building constant uuid := '01a24000-0000-7000-8000-000000000024';
begin
  perform 1 from public.organization_members m
  where m.organization_id = building and m.user_id = resident and m.status = 'active'
    and public.is_active_member(building)
  for share;
  if not found then
    raise exception 'Active building membership required' using errcode = '42501';
  end if;

  if p_display_name is null or char_length(btrim(p_display_name)) not between 1 and 80 then
    raise exception 'Invalid display name' using errcode = '22023';
  end if;

  update public.profiles set display_name = btrim(p_display_name) where id = resident;
  insert into public.building_resident_profiles (organization_id, user_id, apartment_number, parking_space_number)
  values (building, resident, btrim(p_apartment_number), btrim(p_parking_space_number))
  on conflict (organization_id, user_id) do update
  set apartment_number = excluded.apartment_number, parking_space_number = excluded.parking_space_number;
end;
$$;

revoke execute on function public.update_my_building_resident_profile(text, text, text) from public, anon;
grant execute on function public.update_my_building_resident_profile(text, text, text) to authenticated;
