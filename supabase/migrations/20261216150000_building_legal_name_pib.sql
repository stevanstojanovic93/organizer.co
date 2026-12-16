alter table public.building_details
  add column legal_name text not null default '' check (char_length(legal_name) <= 160),
  add column pib text not null default '' check (pib ~ '^([0-9]{9})?$');

grant update (legal_name, pib) on public.building_details to authenticated;

alter table public.building_details
  add column city text not null default '' check (char_length(city) <= 80),
  add column postal_code text not null default '' check (postal_code ~ '^([0-9]{5})?$');

grant update (city, postal_code) on public.building_details to authenticated;

alter table public.building_details
  add column investor_phone text not null default '' check (investor_phone ~ '^([+]?[0-9]{3,20})?$');

grant update (investor_phone) on public.building_details to authenticated;
