alter table public.building_details
  add column registration_number text not null default '' check (registration_number ~ '^([0-9]{8})?$'),
  add column identification_mark text not null default '' check (char_length(identification_mark) <= 120),
  add column payment_code text not null default '189' check (payment_code ~ '^[12][0-9]{2}$');

grant update (registration_number, identification_mark, payment_code) on public.building_details to authenticated;

create table public.building_apartments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.building_details(organization_id) on delete cascade,
  number int not null check (number between 1 and 999),
  owner_name text not null check (char_length(btrim(owner_name)) between 1 and 200),
  area_m2 numeric not null check (area_m2 > 0 and area_m2 < 100000 and scale(area_m2) <= 2),
  parking_area_m2 numeric check (parking_area_m2 > 0 and parking_area_m2 < 100000 and scale(parking_area_m2) <= 2),
  opening_debt numeric not null default 0 check (opening_debt >= 0 and opening_debt < 100000000 and scale(opening_debt) <= 2),
  active boolean not null default true,
  unique (organization_id, number)
);

alter table public.building_apartments enable row level security;
revoke all on public.building_apartments from public, anon, authenticated;
grant select, insert, update, delete on public.building_apartments to authenticated;

create or replace function private.has_building_role(p_organization_id uuid, p_roles text[])
returns boolean language sql stable security definer set search_path = '' as $$
  select public.is_active_member(p_organization_id) and exists (
    select 1 from public.organization_members m
    where m.organization_id = p_organization_id and m.user_id = (select auth.uid())
      and m.status = 'active' and m.role::text = any (p_roles)
  );
$$;
revoke execute on function private.has_building_role(uuid, text[]) from public, anon;
grant execute on function private.has_building_role(uuid, text[]) to authenticated;

create policy "building owners and admins read the register" on public.building_apartments
  for select to authenticated using (private.has_building_role(organization_id, array['owner', 'admin']));
create policy "building owners add apartments" on public.building_apartments
  for insert to authenticated with check (private.has_building_role(organization_id, array['owner']));
create policy "building owners edit apartments" on public.building_apartments
  for update to authenticated using (private.has_building_role(organization_id, array['owner']))
  with check (private.has_building_role(organization_id, array['owner']));
create policy "building owners remove apartments" on public.building_apartments
  for delete to authenticated using (private.has_building_role(organization_id, array['owner']));
