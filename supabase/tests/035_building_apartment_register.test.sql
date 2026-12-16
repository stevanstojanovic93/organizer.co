begin;
\ir helpers/fixtures.psql

select plan(9);

insert into public.organizations (id, name, slug, is_listed)
values ('01a24000-0000-7000-8000-000000000024', 'Register test building', 'register-test-building', false)
on conflict (id) do nothing;
insert into public.building_details (organization_id, street)
values ('01a24000-0000-7000-8000-000000000024', 'Test Street 24')
on conflict (organization_id) do nothing;
delete from public.organization_members
where organization_id = '01a24000-0000-7000-8000-000000000024'
  and user_id in (tests.uid('owner@acme.test'), tests.uid('admin@acme.test'), tests.uid('mem1@acme.test'));
insert into public.organization_members (organization_id, user_id, role)
values
  ('01a24000-0000-7000-8000-000000000024', tests.uid('owner@acme.test'), 'owner'),
  ('01a24000-0000-7000-8000-000000000024', tests.uid('admin@acme.test'), 'admin'),
  ('01a24000-0000-7000-8000-000000000024', tests.uid('mem1@acme.test'), 'member');
delete from public.building_apartments where organization_id = '01a24000-0000-7000-8000-000000000024';

select tests.login('owner@acme.test');
select lives_ok(
  $$insert into public.building_apartments (organization_id, number, owner_name, area_m2, parking_area_m2)
    values ('01a24000-0000-7000-8000-000000000024', 43, 'Test Owner A, Test Owner B', 90, 13)$$,
  'the owner can add an apartment');
select throws_ok(
  $$insert into public.building_apartments (organization_id, number, owner_name, area_m2)
    values ('01a24000-0000-7000-8000-000000000024', 43, 'Someone Else', 50)$$,
  '23505', null, 'apartment numbers are unique per building');
select throws_ok(
  $$insert into public.building_apartments (organization_id, number, owner_name, area_m2)
    values ('01a24000-0000-7000-8000-000000000024', 44, 'Someone Else', 0)$$,
  '23514', null, 'an apartment needs a positive area');
select lives_ok(
  $$update public.building_details set registration_number = '18455951', identification_mark = 'PU Test',
      payment_code = '189'
    where organization_id = '01a24000-0000-7000-8000-000000000024'$$,
  'the owner can set registration number, identification mark and payment code');
select throws_ok(
  $$update public.building_details set registration_number = '123'
    where organization_id = '01a24000-0000-7000-8000-000000000024'$$,
  '23514', null, 'a registration number has eight digits');

select tests.login('admin@acme.test');
select is(
  (select count(*)::int from public.building_apartments where organization_id = '01a24000-0000-7000-8000-000000000024'),
  1, 'an admin can read the register');
select throws_ok(
  $$insert into public.building_apartments (organization_id, number, owner_name, area_m2)
    values ('01a24000-0000-7000-8000-000000000024', 45, 'Admin Insert', 40)$$,
  '42501', null, 'an admin cannot change the register');

select tests.login('mem1@acme.test');
select is(
  (select count(*)::int from public.building_apartments where organization_id = '01a24000-0000-7000-8000-000000000024'),
  0, 'a member cannot read the register');
update public.building_apartments set owner_name = 'Hijacked'
where organization_id = '01a24000-0000-7000-8000-000000000024';
reset role;
select is(
  (select owner_name from public.building_apartments where organization_id = '01a24000-0000-7000-8000-000000000024'),
  'Test Owner A, Test Owner B', 'a member cannot edit the register');

select * from finish();
rollback;
