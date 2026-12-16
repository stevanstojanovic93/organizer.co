begin;
\ir helpers/fixtures.psql

select plan(13);

insert into public.organizations (id, name, slug, is_listed)
values ('01a24000-0000-7000-8000-000000000024', 'Status test building', 'status-test-building', false)
on conflict (id) do nothing;
insert into public.building_details (organization_id, street)
values ('01a24000-0000-7000-8000-000000000024', 'Test Street')
on conflict (organization_id) do nothing;
insert into public.organization_members (organization_id, user_id, role)
values
  ('01a24000-0000-7000-8000-000000000024', tests.uid('owner@acme.test'), 'owner'),
  ('01a24000-0000-7000-8000-000000000024', tests.uid('admin@acme.test'), 'admin'),
  ('01a24000-0000-7000-8000-000000000024', tests.uid('mem1@acme.test'), 'member');

insert into public.building_issues (id, organization_id, description, priority)
values ('00000000-0000-7000-8000-000000000034', '01a24000-0000-7000-8000-000000000024', 'Status test issue', 'medium');

select tests.login('owner@acme.test');
select is(
  (select status::text from public.building_issues where id = '00000000-0000-7000-8000-000000000034'),
  'todo', 'new reports start as to do');
select throws_ok(
  $$select public.set_building_issue_status('00000000-0000-7000-8000-000000000034', 'blocked', E' \n ')$$,
  '23514', null, 'a blocked issue requires a nonblank reason');
select lives_ok(
  $$select public.set_building_issue_status('00000000-0000-7000-8000-000000000034', 'blocked', 'Waiting for parts')$$,
  'the owner can save a blocked issue with its reason');
select is(
  public.get_building_issue_blocking_reason('00000000-0000-7000-8000-000000000034'),
  'Waiting for parts', 'the owner can read the saved reason');

select tests.login('mem1@acme.test');
select is(
  (select status::text from public.building_issues where id = '00000000-0000-7000-8000-000000000034'),
  'blocked', 'a member can see the blocked status');
select is(
  (select blocking_reason from public.building_issues where id = '00000000-0000-7000-8000-000000000034'),
  'Waiting for parts', 'a member can read the published blocking reason');
select throws_ok(
  $$select public.set_building_issue_status('00000000-0000-7000-8000-000000000034', 'blocked', 'Changed')$$,
  '42501', 'Active building ownership required', 'a member cannot edit the reason');

select tests.login('admin@acme.test');
select throws_ok(
  $$select public.set_building_issue_status('00000000-0000-7000-8000-000000000034', 'resolved')$$,
  '42501', 'Active building ownership required', 'an admin cannot change status');
select throws_ok(
  $$update public.building_issues set resolved_at = now() where id = '00000000-0000-7000-8000-000000000034'$$,
  '42501', null, 'an admin cannot use the old write path');

select tests.login('owner@acme.test');
select public.set_building_issue_status('00000000-0000-7000-8000-000000000034', 'resolved');
select ok(
  (select status = 'resolved' and resolved_at is not null from public.building_issues
    where id = '00000000-0000-7000-8000-000000000034'),
  'resolving sets the archive timestamp');
select is(
  public.get_building_issue_blocking_reason('00000000-0000-7000-8000-000000000034'),
  null::text, 'leaving the blocked status clears the reason');
select public.set_building_issue_status('00000000-0000-7000-8000-000000000034', 'in_progress');
select ok(
  (select status = 'in_progress' and resolved_at is null from public.building_issues
    where id = '00000000-0000-7000-8000-000000000034'),
  'reopening puts the issue back in the open list');

select tests.login('other@globex.test');
select is_empty(
  $$select status, blocking_reason from public.building_issues where id = '00000000-0000-7000-8000-000000000034'$$,
  'outsiders cannot read the status or reason');

select * from finish();
rollback;
