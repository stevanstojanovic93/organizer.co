alter table public.building_resident_profiles
  add column if not exists water_meter_number text not null default '' check (char_length(water_meter_number) <= 40),
  add column if not exists electricity_meter_number text not null default '' check (char_length(electricity_meter_number) <= 40);

create or replace function public.update_my_building_resident_profile(
  p_display_name text, p_apartment_number text, p_parking_space_number text, p_apartment_area_m2 numeric,
  p_water_meter_number text, p_electricity_meter_number text
)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.update_my_building_resident_profile(
    p_display_name, p_apartment_number, p_parking_space_number, p_apartment_area_m2
  );
  update public.building_resident_profiles
  set water_meter_number = btrim(p_water_meter_number),
      electricity_meter_number = btrim(p_electricity_meter_number)
  where organization_id = '01a24000-0000-7000-8000-000000000024'
    and user_id = auth.uid();
end;
$$;

revoke execute on function public.update_my_building_resident_profile(text, text, text, numeric, text, text) from public, anon;
grant execute on function public.update_my_building_resident_profile(text, text, text, numeric, text, text) to authenticated;
