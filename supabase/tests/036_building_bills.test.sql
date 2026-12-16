begin;
\ir helpers/fixtures.psql

select plan(23);

insert into public.organizations (id, name, slug, is_listed)
values ('01a24000-0000-7000-8000-000000000024', 'Bills test building', 'bills-test-building', false)
on conflict (id) do nothing;
insert into public.building_details (organization_id, street)
values ('01a24000-0000-7000-8000-000000000024', 'Durmitorska 24')
on conflict (organization_id) do nothing;
update public.building_details
set street = 'Durmitorska 24', postal_code = '34000', city = 'Kragujevac', legal_name = 'SZ Test 24'
where organization_id = '01a24000-0000-7000-8000-000000000024';
delete from public.organization_members
where organization_id = '01a24000-0000-7000-8000-000000000024'
  and user_id in (tests.uid('owner@acme.test'), tests.uid('admin@acme.test'), tests.uid('mem1@acme.test'));
insert into public.organization_members (organization_id, user_id, role)
values
  ('01a24000-0000-7000-8000-000000000024', tests.uid('owner@acme.test'), 'owner'),
  ('01a24000-0000-7000-8000-000000000024', tests.uid('admin@acme.test'), 'admin'),
  ('01a24000-0000-7000-8000-000000000024', tests.uid('mem1@acme.test'), 'member');
delete from public.building_bills where organization_id = '01a24000-0000-7000-8000-000000000024';
delete from public.building_apartments where organization_id = '01a24000-0000-7000-8000-000000000024';
insert into public.building_apartments (id, organization_id, number, owner_name, area_m2, parking_area_m2, opening_debt, active)
values
  ('00000000-0000-7000-8000-000000000043', '01a24000-0000-7000-8000-000000000024', 43, 'Test Owner A, Test Owner B', 90, 13, 2483.04, true),
  ('00000000-0000-7000-8000-000000000007', '01a24000-0000-7000-8000-000000000024', 7, 'Test Owner C', 50, null, 0, true),
  ('00000000-0000-7000-8000-000000000009', '01a24000-0000-7000-8000-000000000024', 9, 'Test Owner D', 60, null, 0, false);

create temporary table services on commit drop as select $$[
  {"label": "Investiciono održavanje", "unit": "M2", "price": 7.00, "basis": "area", "apartment_ids": null},
  {"label": "Tekuće održavanje", "unit": "KOM", "price": 808.36, "basis": "one", "apartment_ids": null},
  {"label": "Naknada za upravljanje", "unit": "KOM", "price": 600.00, "basis": "one", "apartment_ids": null},
  {"label": "Garaža - tekuće održavanje", "unit": "KOM", "price": 248.73, "basis": "parking_one", "apartment_ids": null},
  {"label": "Garaža - investiciono održavanje", "unit": "KOM", "price": 2.15, "basis": "parking", "apartment_ids": null},
  {"label": "Zajednička potrošnja", "unit": "KOM", "price": 1100.00, "basis": "one", "apartment_ids": null},
  {"label": "Čišćenje", "unit": "KOM", "price": 300, "basis": "one", "apartment_ids": ["00000000-0000-7000-8000-000000000007"]}
]$$::jsonb as value;
grant select on services to authenticated;

select is(private.mod97_reference('1126216597'), '841126216597', 'model 97 check digits match the sample');

select tests.login('mem1@acme.test');
select throws_ok(
  $$select public.generate_building_bills('2026-11-01', (select value from services), '2026-11-27', '2026-12-08')$$,
  '42501', null, 'a member cannot generate bills');
select tests.login('admin@acme.test');
select throws_ok(
  $$select public.generate_building_bills('2026-11-01', (select value from services), '2026-11-27', '2026-12-08')$$,
  '42501', null, 'an admin cannot generate bills');

select tests.login('owner@acme.test');
select throws_ok(
  $$select public.generate_building_bills('2026-11-15', (select value from services), '2026-11-27', '2026-12-08')$$,
  '22023', null, 'the period must be the first day of a month');
select is(
  (select count(*)::int from public.generate_building_bills('2026-11-01', (select value from services), '2026-11-27', '2026-12-08')),
  2, 'one bill per active apartment');

select is(
  (select row(invoice_number, payment_reference, subtotal, previous_debt, total)::text from public.building_bills
    where apartment_id = '00000000-0000-7000-8000-000000000043' and period = '2026-11-01'),
  row('2420261143', '582420261143', 3415.04::numeric(12,2), 2483.04::numeric(12,2), 5898.08::numeric(12,2))::text,
  'apartment 43 matches the sample bill');
select is(
  (select jsonb_array_length(lines) from public.building_bills
    where apartment_id = '00000000-0000-7000-8000-000000000043' and period = '2026-11-01'),
  6, 'apartment 43 has the six standard lines');
select is(
  (select lines -> 4 from public.building_bills
    where apartment_id = '00000000-0000-7000-8000-000000000043' and period = '2026-11-01'),
  '{"label": "Garaža - investiciono održavanje", "unit": "KOM", "price": 2.15, "quantity": 13, "amount": 27.95}'::jsonb,
  'parking-based line uses the parking area');
select is(
  (select row(recipient_name, recipient_address, supplied_on)::text from public.building_bills
    where apartment_id = '00000000-0000-7000-8000-000000000043' and period = '2026-11-01'),
  row('Test Owner A, Test Owner B', 'Durmitorska 24/43, 34000 Kragujevac', '2026-11-27'::date)::text,
  'recipient and supply date are snapshotted');
select is(
  (select array_agg(l ->> 'label' order by ord) from public.building_bills b,
    jsonb_array_elements(b.lines) with ordinality as x(l, ord)
    where apartment_id = '00000000-0000-7000-8000-000000000007' and period = '2026-11-01'),
  array['Investiciono održavanje', 'Tekuće održavanje', 'Naknada za upravljanje', 'Zajednička potrošnja', 'Čišćenje'],
  'no garage lines without parking, custom line only where selected');
select is(
  (select previous_debt from public.building_bills
    where apartment_id = '00000000-0000-7000-8000-000000000007' and period = '2026-11-01'),
  0::numeric(12,2), 'no opening debt means no DUG');
select throws_ok(
  $$select public.generate_building_bills('2026-11-01', (select value from services), '2026-11-27', '2026-12-08')$$,
  '23505', null, 'a month cannot be generated twice');
select throws_ok(
  $$select public.generate_building_bills('2026-10-01', (select value from services), '2026-10-27', '2026-11-07')$$,
  '22023', null, 'an earlier month cannot be generated after a later one');

select is(
  (select previous_debt from public.generate_building_bills('2026-12-01', (select value from services), '2026-12-27', '2027-01-07')
    where apartment_id = '00000000-0000-7000-8000-000000000043'),
  5898.08::numeric(12,2), 'an unpaid bill carries its total, without counting older debt twice');

select lives_ok(
  $$select public.set_building_bill_paid(
      (select id from public.building_bills where apartment_id = '00000000-0000-7000-8000-000000000043' and period = '2026-12-01'),
      true)$$,
  'the owner can mark a bill paid');
select is(
  (select previous_debt from public.generate_building_bills('2027-01-01', (select value from services), '2027-01-27', '2027-02-07')
    where apartment_id = '00000000-0000-7000-8000-000000000043'),
  0::numeric(12,2), 'a paid bill carries no debt');

select throws_ok(
  $$select public.delete_building_bills('2026-11-01')$$,
  '22023', null, 'only the latest month can be deleted');
select is(public.delete_building_bills('2027-01-01'), 2, 'the latest month can be deleted');

select tests.login('admin@acme.test');
select is(
  (select count(*)::int from public.building_bills where organization_id = '01a24000-0000-7000-8000-000000000024'),
  4, 'an admin can read bills');
select throws_ok(
  $$select public.set_building_bill_paid(
      (select id from public.building_bills where apartment_id = '00000000-0000-7000-8000-000000000007' limit 1), true)$$,
  '42501', null, 'an admin cannot mark bills paid');
select throws_ok(
  $$select public.delete_building_bills('2026-12-01')$$,
  '42501', null, 'an admin cannot delete bills');

select tests.login('mem1@acme.test');
select is(
  (select count(*)::int from public.building_bills where organization_id = '01a24000-0000-7000-8000-000000000024'),
  0, 'a member cannot read bills');
select throws_ok(
  $$insert into public.building_bills (organization_id, apartment_id, period, invoice_number, payment_reference,
      recipient_name, recipient_address, issued_on, due_on, supplied_on, lines, subtotal, previous_debt, total)
    values ('01a24000-0000-7000-8000-000000000024', '00000000-0000-7000-8000-000000000007', '2027-03-01', 'x', 'x',
      'x', 'x', now(), now(), now(), '[]', 0, 0, 0)$$,
  '42501', null, 'bills cannot be written directly');

select * from finish();
rollback;
