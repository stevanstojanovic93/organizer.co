begin;
\ir helpers/fixtures.psql

select plan(24);

select tests.create_user('superowner@platform.test');
insert into private.platform_superowner (user_id) values (tests.uid('superowner@platform.test'));

select throws_ok(
  $$insert into private.platform_superowner (user_id) values (tests.uid('owner@acme.test'))$$,
  '23505', null, 'the platform role can have only one holder');

select tests.login_anon();
select throws_ok('select public.is_superowner()', '42501', null, 'anonymous callers cannot check platform access');

select tests.login('owner@acme.test');
select ok(not public.is_superowner(), 'an organization owner has no platform role');
select throws_ok(
  $$update private.platform_superowner set user_id = auth.uid()$$,
  '42501', null, 'organization owners cannot assign themselves the platform role');
select throws_ok(
  $$select public.delete_organization('00000000-0000-7000-8000-00000000a001')$$,
  '42501', null, 'organization owners cannot permanently delete their own organization');
select is(
  (select count(*) from public.organizations where slug = 'globex'),
  0::bigint, 'organization owners cannot see other tenants');
select throws_ok(
  $$select public.create_organization(E'  ACME\t', 'different-slug')$$,
  '23505', 'organization_name_taken', 'the same normalized name is rejected even with a new slug');
select throws_ok(
  $$update public.organizations set name = 'Globex' where slug = 'acme'$$,
  '23505', 'organization_name_taken', 'direct renames cannot claim another organization name');
select lives_ok(
  $$select public.create_organization('Another Organization', 'another-org')$$,
  'creating an organization with a unique name still works');
select throws_ok(
  $$select public.create_organization(E' another\n  ORGANIZATION ', 'different-organization')$$,
  '23505', 'organization_name_taken', 'case and whitespace do not make the name unique');

select tests.login('mem1@acme.test');
insert into public.tribes (id, organization_id, name, slug, leader_id)
values ('00000000-0000-7000-8000-0000000a0101', '00000000-0000-7000-8000-00000000a001',
        'Team Acme', 'team-acme', auth.uid());
insert into public.activities (id, organization_id, tribe_id, type_id, host_id, title, starts_at, details)
values ('00000000-0000-7000-8000-0000000a0201', '00000000-0000-7000-8000-00000000a001',
        '00000000-0000-7000-8000-0000000a0101', '00000000-0000-7000-8000-0000000c0001',
        auth.uid(), 'Team game', now() + interval '2 hours', '{"format": "singles"}');
insert into public.reports (id, organization_id, subject_type, subject_id, reporter_id, reason)
values ('00000000-0000-7000-8000-0000000a0301', '00000000-0000-7000-8000-00000000a001',
        'activity', '00000000-0000-7000-8000-0000000a0201', auth.uid(), 'Test report');

select tests.login('superowner@platform.test');
select ok(public.is_superowner(), 'the designated identity has platform access without a membership');
select is((select count(*) from public.my_memberships()), 0::bigint, 'platform access creates no organization membership');
select is(
  (select count(*) from public.organizations where slug in ('acme', 'globex')),
  2::bigint, 'the superowner can read both tenants');
select is(
  (select display_name from public.profiles where id = tests.uid('other@globex.test')),
  'other', 'the platform member list can read names across tenants');
select lives_ok(
  $$select public.set_member_role('00000000-0000-7000-8000-00000000b001', tests.uid('other@globex.test'), 'owner')$$,
  'the superowner can grant a tenant owner role');
select is(
  (select role::text from public.organization_members where user_id = tests.uid('other@globex.test')),
  'owner', 'the role change persists in the correct tenant');
select lives_ok(
  $$select public.handle_report('00000000-0000-7000-8000-0000000a0301', 'dismissed')$$,
  'the superowner can handle another tenant’s report');
select lives_ok(
  $$select public.delete_organization('00000000-0000-7000-8000-00000000a001')$$,
  'the superowner can permanently delete a tenant');
select lives_ok(
  $$select public.delete_organization('00000000-0000-7000-8000-00000000a001')$$,
  'retrying a completed deletion succeeds');
select ok(public.is_superowner(), 'deleting a tenant does not change platform access');

reset role;
select ok(
  not exists (select 1 from public.organizations where id = '00000000-0000-7000-8000-00000000a001')
  and not exists (select 1 from public.organization_members where organization_id = '00000000-0000-7000-8000-00000000a001')
  and not exists (select 1 from public.tribes where organization_id = '00000000-0000-7000-8000-00000000a001')
  and not exists (select 1 from public.activities where organization_id = '00000000-0000-7000-8000-00000000a001')
  and not exists (select 1 from public.conversations where organization_id = '00000000-0000-7000-8000-00000000a001')
  and not exists (select 1 from public.reports where organization_id = '00000000-0000-7000-8000-00000000a001'),
  'organization deletion cascades to memberships, groups, activities, conversations and reports');
select ok(
  exists (select 1 from public.organizations where slug = 'globex')
  and exists (select 1 from auth.users where email = 'owner@acme.test'),
  'the other tenant and Auth accounts survive the deletion');
select is(
  (select count(*) from public.audit_log
   where action = 'organization.deleted' and subject_id = '00000000-0000-7000-8000-00000000a001'
     and actor_id = tests.uid('superowner@platform.test')),
  1::bigint, 'the deletion is audited once independently of the tenant');

select tests.login('superowner@platform.test');
select lives_ok(
  $$select public.create_organization('Acme', 'acme-recreated')$$,
  'a permanently deleted organization releases its name');

select * from finish();
rollback;
