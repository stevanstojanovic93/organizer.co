alter table public.building_utility_rates
  add column if not exists electricity numeric
  check (electricity >= 0 and electricity < 1000000 and scale(electricity) <= 2);
