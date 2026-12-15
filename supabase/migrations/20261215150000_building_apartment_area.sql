alter table public.building_resident_profiles
  add column if not exists apartment_area_m2 numeric
  check (apartment_area_m2 > 0 and apartment_area_m2 < 1000000 and scale(apartment_area_m2) <= 2);

create or replace function public.update_my_building_resident_profile(
  p_display_name text, p_apartment_number text, p_parking_space_number text, p_apartment_area_m2 numeric
)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.update_my_building_resident_profile(p_display_name, p_apartment_number, p_parking_space_number);
  update public.building_resident_profiles
  set apartment_area_m2 = p_apartment_area_m2
  where organization_id = '01a24000-0000-7000-8000-000000000024'
    and user_id = auth.uid();
end;
$$;

revoke execute on function public.update_my_building_resident_profile(text, text, text, numeric) from public, anon;
grant execute on function public.update_my_building_resident_profile(text, text, text, numeric) to authenticated;
