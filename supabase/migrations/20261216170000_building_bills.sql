-- Model 97 payment reference: ISO 7064 MOD 97-10 check digits followed by the number.
create or replace function private.mod97_reference(p_number text)
returns text language sql immutable strict set search_path = '' as $$
  select lpad((98 - (p_number::numeric * 100) % 97)::int::text, 2, '0') || p_number;
$$;
revoke execute on function private.mod97_reference(text) from public, anon;
grant execute on function private.mod97_reference(text) to authenticated;

create table public.building_bills (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.building_details(organization_id) on delete cascade,
  apartment_id uuid not null references public.building_apartments(id) on delete restrict,
  period date not null check (extract(day from period) = 1),
  invoice_number text not null,
  payment_reference text not null,
  recipient_name text not null,
  recipient_address text not null,
  issued_on date not null,
  due_on date not null,
  supplied_on date not null,
  lines jsonb not null check (jsonb_typeof(lines) = 'array'),
  subtotal numeric(12,2) not null,
  previous_debt numeric(12,2) not null,
  total numeric(12,2) not null,
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  unique (organization_id, apartment_id, period),
  unique (organization_id, invoice_number)
);

create index building_bills_period_idx on public.building_bills (organization_id, period desc);

alter table public.building_bills enable row level security;
revoke all on public.building_bills from public, anon, authenticated;
grant select on public.building_bills to authenticated;

create policy "building owners and admins read bills" on public.building_bills
  for select to authenticated using (private.has_building_role(organization_id, array['owner', 'admin']));

create or replace function public.generate_building_bills(
  p_period date, p_services jsonb, p_issued_on date, p_due_on date
)
returns setof public.building_bills language plpgsql security definer set search_path = '' as $$
declare
  building constant uuid := '01a24000-0000-7000-8000-000000000024';
  details public.building_details;
  street_digits text;
  apt public.building_apartments;
  service jsonb;
  basis text;
  price numeric;
  quantity numeric;
  amount numeric;
  bill_lines jsonb;
  bill_subtotal numeric;
  debt numeric;
  previous public.building_bills;
  invoice text;
  location text;
  result public.building_bills;
begin
  if not private.has_building_role(building, array['owner']) then
    raise exception 'Only the building owner can generate bills' using errcode = '42501';
  end if;
  if p_period is null or extract(day from p_period) <> 1 then
    raise exception 'The period must be the first day of a month' using errcode = '22023';
  end if;
  if p_issued_on is null or p_due_on is null or p_due_on < p_issued_on then
    raise exception 'Invalid issue or due date' using errcode = '22023';
  end if;
  if p_services is null or jsonb_typeof(p_services) <> 'array' or jsonb_array_length(p_services) = 0 then
    raise exception 'At least one service is required' using errcode = '22023';
  end if;

  -- Serialize generation for the building.
  select * into details from public.building_details where organization_id = building for update;
  if exists (select 1 from public.building_bills where organization_id = building and period = p_period) then
    raise exception 'Bills already exist for this month' using errcode = '23505';
  end if;
  if exists (select 1 from public.building_bills where organization_id = building and period > p_period) then
    raise exception 'A later month already has bills' using errcode = '22023';
  end if;

  street_digits := regexp_replace(details.street, '\D', '', 'g');
  if street_digits = '' then
    raise exception 'The building street needs a number' using errcode = '22023';
  end if;
  location := btrim(details.postal_code || ' ' || details.city);

  for service in select value from jsonb_array_elements(p_services) loop
    basis := service ->> 'basis';
    if char_length(btrim(coalesce(service ->> 'label', ''))) not between 1 and 120
      or char_length(coalesce(service ->> 'unit', '')) > 10
      or basis is null or basis not in ('one', 'area', 'parking', 'parking_one')
      or jsonb_typeof(service -> 'price') <> 'number' or (service ->> 'price')::numeric < 0
      or (service ? 'apartment_ids' and jsonb_typeof(service -> 'apartment_ids') not in ('array', 'null')) then
      raise exception 'Invalid service' using errcode = '22023';
    end if;
  end loop;

  for apt in
    select * from public.building_apartments where organization_id = building and active order by number
  loop
    bill_lines := '[]'::jsonb;
    bill_subtotal := 0;
    for service in select value from jsonb_array_elements(p_services) loop
      if jsonb_typeof(service -> 'apartment_ids') = 'array' and not (service -> 'apartment_ids') ? apt.id::text then
        continue;
      end if;
      basis := service ->> 'basis';
      quantity := case basis
        when 'one' then 1
        when 'area' then apt.area_m2
        when 'parking' then apt.parking_area_m2
        when 'parking_one' then case when apt.parking_area_m2 is null then null else 1 end
      end;
      continue when quantity is null;
      price := (service ->> 'price')::numeric;
      amount := round(quantity * price, 2);
      bill_lines := bill_lines || jsonb_build_array(jsonb_build_object(
        'label', btrim(service ->> 'label'), 'unit', coalesce(service ->> 'unit', ''),
        'price', price, 'quantity', quantity, 'amount', amount));
      bill_subtotal := bill_subtotal + amount;
    end loop;

    select * into previous from public.building_bills
    where apartment_id = apt.id and period < p_period order by period desc limit 1;
    debt := case
      when previous.id is null then apt.opening_debt
      when previous.paid_at is null then previous.total
      else 0
    end;

    invoice := street_digits || to_char(p_period, 'YYYYMM') || apt.number::text;
    insert into public.building_bills (
      organization_id, apartment_id, period, invoice_number, payment_reference, recipient_name, recipient_address,
      issued_on, due_on, supplied_on, lines, subtotal, previous_debt, total
    ) values (
      building, apt.id, p_period, invoice, private.mod97_reference(invoice), apt.owner_name,
      details.street || '/' || apt.number::text || case when location <> '' then ', ' || location else '' end,
      p_issued_on, p_due_on, p_issued_on, bill_lines, bill_subtotal, debt, bill_subtotal + debt
    ) returning * into result;
    return next result;
  end loop;
end;
$$;

create or replace function public.delete_building_bills(p_period date)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  building constant uuid := '01a24000-0000-7000-8000-000000000024';
  deleted integer;
begin
  if not private.has_building_role(building, array['owner']) then
    raise exception 'Only the building owner can delete bills' using errcode = '42501';
  end if;
  perform 1 from public.building_details where organization_id = building for update;
  if p_period is distinct from (select max(period) from public.building_bills where organization_id = building) then
    raise exception 'Only the latest month can be deleted' using errcode = '22023';
  end if;
  delete from public.building_bills where organization_id = building and period = p_period;
  get diagnostics deleted = row_count;
  return deleted;
end;
$$;

create or replace function public.set_building_bill_paid(p_bill_id uuid, p_paid boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare
  building constant uuid := '01a24000-0000-7000-8000-000000000024';
begin
  if not private.has_building_role(building, array['owner']) then
    raise exception 'Only the building owner can mark bills paid' using errcode = '42501';
  end if;
  update public.building_bills
  set paid_at = case when p_paid then coalesce(paid_at, now()) end
  where id = p_bill_id and organization_id = building;
  if not found then
    raise exception 'Bill not found' using errcode = 'P0002';
  end if;
end;
$$;

revoke execute on function public.generate_building_bills(date, jsonb, date, date) from public, anon;
revoke execute on function public.delete_building_bills(date) from public, anon;
revoke execute on function public.set_building_bill_paid(uuid, boolean) from public, anon;
grant execute on function public.generate_building_bills(date, jsonb, date, date) to authenticated;
grant execute on function public.delete_building_bills(date) to authenticated;
grant execute on function public.set_building_bill_paid(uuid, boolean) to authenticated;
