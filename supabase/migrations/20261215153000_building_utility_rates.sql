create table if not exists public.building_utility_rates (
  organization_id uuid primary key references public.building_details(organization_id) on delete cascade,
  water numeric check (water >= 0 and water < 1000000 and scale(water) <= 2),
  heating numeric check (heating >= 0 and heating < 1000000 and scale(heating) <= 2),
  gas numeric check (gas >= 0 and gas < 1000000 and scale(gas) <= 2)
);

alter table public.building_utility_rates enable row level security;
revoke all on public.building_utility_rates from public, anon, authenticated;
grant select, insert, update on public.building_utility_rates to authenticated;

drop policy if exists "active residents read utility rates" on public.building_utility_rates;
create policy "active residents read utility rates" on public.building_utility_rates
  for select to authenticated using (
    exists (select 1 from public.building_details d where d.organization_id = building_utility_rates.organization_id)
  );

drop policy if exists "active building owners manage utility rates" on public.building_utility_rates;
create policy "active building owners manage utility rates" on public.building_utility_rates
  for all to authenticated using (
    exists (
      select 1 from public.organization_members m
      where m.organization_id = building_utility_rates.organization_id
        and m.user_id = (select auth.uid()) and m.status = 'active' and m.role = 'owner'
    )
  );
