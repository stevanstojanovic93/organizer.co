begin;
\ir helpers/fixtures.psql

select plan(39);

select tests.create_user('owner@building.test');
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

select tests.login('owner@building.test');
select throws_ok(
  $$update public.organizations set is_listed = true where id = '01a24000-0000-7000-8000-000000000024'$$,
  '23514', null, 'the building cannot be publicly listed');
select lives_ok(
  $$update public.building_details set electrician_phone = '+381601234567'
    where organization_id = '01a24000-0000-7000-8000-000000000024'$$,
  'the owner can configure a service phone number');
select lives_ok(
  $$update public.building_details set legal_name = 'Stambena zajednica Durmitorska 24', pib = '123456789'
    where organization_id = '01a24000-0000-7000-8000-000000000024'$$,
  'the owner can set the legal name and PIB');
select throws_ok(
  $$update public.building_details set pib = '12345'
    where organization_id = '01a24000-0000-7000-8000-000000000024'$$,
  '23514', null, 'a PIB must have nine digits');
select throws_ok(
  $$update public.building_details set legal_name = repeat('x', 161)
    where organization_id = '01a24000-0000-7000-8000-000000000024'$$,
  '23514', null, 'the legal name is length limited');
select lives_ok(
  $$update public.building_details set city = 'Beograd', postal_code = '11000'
    where organization_id = '01a24000-0000-7000-8000-000000000024'$$,
  'the owner can set the city and postal code');
select throws_ok(
  $$update public.building_details set postal_code = '1100'
    where organization_id = '01a24000-0000-7000-8000-000000000024'$$,
  '23514', null, 'a postal code must have five digits');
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
select is_empty(
  $$select reporter_id from public.building_issues where organization_id = '01a24000-0000-7000-8000-000000000024'$$,
  'outsiders cannot read issue reporter identities');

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
select is(
  (select reporter_id from public.building_issues where description = 'Water in the stairwell'),
  tests.uid('owner@building.test'), 'active residents can read the reporter of a visible issue');

select throws_ok(
  $$select public.set_building_issue_status(id, 'resolved') from public.building_issues where description = 'Water in the stairwell'$$,
  '42501', 'Active building ownership required', 'ordinary members cannot resolve issues');

select tests.login('owner@building.test');
select public.set_building_issue_status(id, 'resolved') from public.building_issues where description = 'Water in the stairwell';
select is_empty(
  $$select id from public.building_issues where organization_id = '01a24000-0000-7000-8000-000000000024' and resolved_at is null$$,
  'resolved issues leave the open list');
-- Attachments use private Storage and are shared only through resident-visible reports.
select lives_ok(
  $$insert into public.building_issues (organization_id, description, priority, photo_path)
    values ('01a24000-0000-7000-8000-000000000024', 'Issue without an attachment', 'low', null)$$,
  'a report with an explicit null photo can be submitted');
select lives_ok(
  $$insert into storage.objects (bucket_id, name)
    values ('building-issue-photos', auth.uid()::text || '/report.webp'),
           ('building-issue-photos', auth.uid()::text || '/discard.webp')$$,
  'a resident can stage issue photos in their folder');
select throws_ok(
  $$insert into storage.objects (bucket_id, name)
    values ('building-issue-photos', 'someone-else/report.webp')$$,
  '42501', null, 'a resident cannot upload into another folder');
select throws_ok(
  $$insert into public.building_issues (organization_id, description, priority, photo_path)
    values ('01a24000-0000-7000-8000-000000000024', 'Missing photo', 'low', auth.uid()::text || '/missing.webp')$$,
  '42501', null, 'an issue cannot reference a missing upload');
select lives_ok(
  $$insert into public.building_issues (organization_id, description, priority, photo_path)
    values ('01a24000-0000-7000-8000-000000000024', 'Broken stair light', 'medium', auth.uid()::text || '/report.webp')$$,
  'a resident can attach their photo to a report');
with deleted as (delete from storage.objects where bucket_id = 'building-issue-photos' returning name)
select is(
  (select array_agg(name) from deleted),
  array[auth.uid()::text || '/discard.webp'], 'the uploader can discard an unlinked photo only');

insert into storage.objects (bucket_id, name)
values ('building-issue-photos', auth.uid()::text || '/draft.webp');

select tests.login('mem1@acme.test');
select results_eq(
  $$select split_part(name, '/', 2) from storage.objects where bucket_id = 'building-issue-photos'$$,
  $$values ('report.webp'::text)$$,
  'another resident can read the attached photo only');
select throws_ok(
  $$insert into public.building_issues (organization_id, description, priority, photo_path)
    select '01a24000-0000-7000-8000-000000000024', 'Another report', 'low', photo_path
    from public.building_issues where description = 'Broken stair light'$$,
  '42501', null, 'another resident cannot attach a photo they did not upload');

select tests.login('other@globex.test');
select is_empty(
  $$select name from storage.objects where bucket_id = 'building-issue-photos'$$,
  'platform access alone cannot read building photos');
select throws_ok(
  $$insert into storage.objects (bucket_id, name)
    values ('building-issue-photos', auth.uid()::text || '/report.webp')$$,
  '42501', null, 'a nonresident cannot upload building photos');

select tests.login('mem1@acme.test');
select lives_ok(
  $$select public.update_my_building_resident_profile('Building resident', '12A', 'P-07')$$,
  'an active resident can save their own profile');
select results_eq(
  $$select apartment_number, parking_space_number from public.building_resident_profiles$$,
  $$values ('12A'::text, 'P-07'::text)$$,
  'the resident can read their own unit and parking identifiers');
select is(
  (select display_name from public.profiles where id = auth.uid()),
  'Building resident', 'the same save updates the resident display name');

select tests.login('owner@building.test');
select is_empty(
  $$select user_id from public.building_resident_profiles$$,
  'even the owner cannot read another resident’s private profile');

select tests.login('other@globex.test');
select throws_ok(
  $$select public.update_my_building_resident_profile('Outsider', '10', 'P-10')$$,
  '42501', 'Active building membership required', 'platform access alone cannot write a resident profile');

select tests.login_anon();
select is_empty(
  $$select name from storage.objects where bucket_id = 'building-issue-photos'$$,
  'anonymous users cannot read issue photos');

select * from finish();
rollback;
