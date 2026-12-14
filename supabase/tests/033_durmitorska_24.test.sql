begin;
\ir helpers/fixtures.psql

select plan(19);

select tests.create_user('owner@building.test');
insert into public.organizations (id, name, slug, created_by, is_listed)
values ('00000000-0000-7000-8000-00000000d024', 'DURMITORSKA 24', 'legacy-durmitorska-24', tests.uid('other@globex.test'), false);
select throws_ok(
  $$select private.provision_durmitorska_24('owner@building.test')$$,
  'P0002', 'query returned no rows', 'an unverified account cannot provision the building');
update auth.users set email_confirmed_at = now() where email = 'owner@building.test';
select private.provision_durmitorska_24('owner@building.test');
select private.provision_durmitorska_24('owner@building.test');

select is(
  (select array_agg(role::text || ':' || status::text) from public.organization_members
    where organization_id = '01a24000-0000-7000-8000-000000000024'),
  array['owner:active'], 'repeat provisioning preserves one initial owner');

select is(
  (select created_by from public.organizations where id = '00000000-0000-7000-8000-00000000d024'),
  tests.uid('other@globex.test'), 'provisioning preserves the existing same-name organization');
select is(
  (select organization_count from private.organization_name_claims where normalized_name = 'durmitorska 24'),
  2, 'both organizations keep the display name reserved');
select throws_ok(
  $$insert into public.organizations (name, slug) values ('Durmitorska 24', 'third-durmitorska-24')$$,
  '23505', 'organization_name_taken', 'other organizations cannot duplicate the reserved name');

select tests.login('owner@building.test');
select throws_ok(
  $$update public.organizations set is_listed = true where id = '01a24000-0000-7000-8000-000000000024'$$,
  '23514', null, 'the building cannot be publicly listed');
select lives_ok(
  $$update public.building_details set electrician_phone = '+381601234567'
    where organization_id = '01a24000-0000-7000-8000-000000000024'$$,
  'the owner can configure a service phone number');
select lives_ok(
  $$insert into public.building_issues (organization_id, description, priority)
    values ('01a24000-0000-7000-8000-000000000024', 'Water in the stairwell', 'critical')$$,
  'the owner can report an issue');
select throws_ok(
  $$insert into public.tribes (organization_id, name, slug, leader_id)
    values ('01a24000-0000-7000-8000-000000000024', 'New group', 'new-group', auth.uid())$$,
  '23514', null, 'the owner cannot create a building group');
select throws_ok(
  $$insert into public.offices (organization_id, name)
    values ('01a24000-0000-7000-8000-000000000024', 'Office')$$,
  '23514', null, 'the owner cannot add an office');

reset role;
insert into public.notifications (organization_id, user_id, type, payload)
values ('01a24000-0000-7000-8000-000000000024', tests.uid('owner@building.test'), 'tribe_activity_published', '{}');
select is_empty(
  $$select id from public.notifications where organization_id = '01a24000-0000-7000-8000-000000000024'$$,
  'building group notifications never reach the delivery trigger');

select tests.login('other@globex.test');
select is_empty(
  $$select id from public.organization_directory('01a24000-0000-7000-8000-000000000024')$$,
  'the workspace is hidden from outsiders');
select is_empty(
  $$select description from public.building_issues where organization_id = '01a24000-0000-7000-8000-000000000024'$$,
  'outsiders cannot read issues');
select throws_ok(
  $$insert into public.building_issues (organization_id, description, priority)
    values ('01a24000-0000-7000-8000-000000000024', 'Outsider entry', 'medium')$$,
  '42501', null, 'outsiders cannot submit issues');

reset role;
insert into private.platform_superowner (user_id) values (tests.uid('other@globex.test'));
select tests.login('other@globex.test');
select is_empty(
  $$select description from public.building_issues where organization_id = '01a24000-0000-7000-8000-000000000024'$$,
  'platform access alone cannot read building reports');

reset role;
insert into public.organization_members (organization_id, user_id)
values ('01a24000-0000-7000-8000-000000000024', tests.uid('mem1@acme.test'));
select tests.login('mem1@acme.test');
select is(
  (select electrician_phone from public.building_details where organization_id = '01a24000-0000-7000-8000-000000000024'),
  '+381601234567', 'active members can see the configured contact');
select is(
  (select description from public.building_issues where organization_id = '01a24000-0000-7000-8000-000000000024' and resolved_at is null),
  'Water in the stairwell', 'active members can see an issue before filing a duplicate');
update public.building_issues set resolved_at = now() where organization_id = '01a24000-0000-7000-8000-000000000024';
select is(
  (select count(id) from public.building_issues where organization_id = '01a24000-0000-7000-8000-000000000024' and resolved_at is null),
  1::bigint, 'ordinary members cannot resolve issues');

select tests.login('owner@building.test');
update public.building_issues set resolved_at = now() where organization_id = '01a24000-0000-7000-8000-000000000024';
select is_empty(
  $$select id from public.building_issues where organization_id = '01a24000-0000-7000-8000-000000000024' and resolved_at is null$$,
  'resolved issues leave the open list');
select * from finish();
rollback;
