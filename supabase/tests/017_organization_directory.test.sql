begin;
\ir helpers/fixtures.psql

select plan(26);
select tests.create_user('applicant@directory.test');

select tests.login('applicant@directory.test');
select is_empty(
  $$select id from public.organization_directory('00000000-0000-7000-8000-00000000a001')$$,
  'private organization is hidden from an applicant');
select throws_ok(
  $$select public.organization_action('00000000-0000-7000-8000-00000000a001', 'join')$$,
  '42501', 'organization unavailable', 'an applicant cannot request a private organization');

select tests.login('owner@acme.test');
select public.organization_action('00000000-0000-7000-8000-00000000a001', 'edit',
  p_name => 'Acme', p_description => 'Community organization', p_listed => true,
  p_category => 'community', p_update_category => true);
select throws_ok(
  $$select public.organization_action('00000000-0000-7000-8000-00000000a001', 'report', p_reason => 'Owner report')$$,
  '42501', 'owners cannot report their own organization', 'the report RPC rejects reports by the owner');
select throws_ok(
  $$insert into public.reports (organization_id, subject_type, subject_id, reporter_id, reason)
    values ('00000000-0000-7000-8000-00000000a001', 'organization',
      '00000000-0000-7000-8000-00000000a001', tests.uid('owner@acme.test'), 'Owner report')$$,
  '42501', 'owners cannot report their own organization', 'direct inserts also reject reports by the owner');
select public.open_organization_chat('00000000-0000-7000-8000-00000000a001');

select tests.login('applicant@directory.test');
select is(
  (select description from public.organization_directory('00000000-0000-7000-8000-00000000a001')),
  'Community organization', 'the directory shows the public description');
select is_empty(
  $$select settings from public.organizations where id = '00000000-0000-7000-8000-00000000a001'$$,
  'public directory access does not expose tenant settings');
select public.organization_action('00000000-0000-7000-8000-00000000a001', 'join');
select public.organization_action('00000000-0000-7000-8000-00000000a001', 'join');
select is(
  (select my_status::text from public.organization_directory('00000000-0000-7000-8000-00000000a001')),
  'pending', 'repeating the request keeps a single pending membership');
select is_empty(
  $$select id from public.conversations where kind = 'organization'$$,
  'a pending member cannot see the organization chat');
select throws_ok(
  $$select public.organization_action('00000000-0000-7000-8000-00000000a001', 'edit', p_name => 'Changed', p_listed => true)$$,
  '42501', 'only owners can edit the organization', 'applicants cannot edit an organization');
select public.organization_action('00000000-0000-7000-8000-00000000a001', 'report', p_reason => 'Directory report');

select tests.login('owner@acme.test');
select ok(exists(select 1 from public.notifications where type = 'organization_reported'),
  'the owner receives an organization report notification');
select is(
  (select display_name from public.profiles where id = tests.uid('applicant@directory.test')),
  'applicant', 'the owner can identify the applicant');
select public.decide_member_approval('00000000-0000-7000-8000-00000000a001', tests.uid('applicant@directory.test'), true);

select tests.login('applicant@directory.test');
select public.touch_organization_presence();
select ok(exists(select 1 from public.notifications where type = 'organization_membership_approved'),
  'the approved applicant receives an inbox event');
select ok(exists(select 1 from public.conversations where kind = 'organization'),
  'approval grants organization chat access');
select is(
  (select online_count from public.organization_directory('00000000-0000-7000-8000-00000000a001')),
  1, 'the directory aggregates recent member presence');

select tests.login('owner@acme.test');
insert into public.messages (conversation_id, organization_id, author_id, body)
select id, organization_id, tests.uid('owner@acme.test'), 'Welcome'
from public.conversations where kind = 'organization' and subject_id = '00000000-0000-7000-8000-00000000a001';

insert into public.tribes (id, organization_id, name, slug, leader_id, is_listed)
values ('00000000-0000-7000-8000-0000000a0101', '00000000-0000-7000-8000-00000000a001',
  'Open group', 'open-group', tests.uid('owner@acme.test'), true);

insert into public.activities (organization_id, tribe_id, type_id, host_id, title,
  visibility, join_policy, status, schedule_kind, details)
select '00000000-0000-7000-8000-00000000a001', '00000000-0000-7000-8000-0000000a0101',
  '00000000-0000-7000-8000-0000000c0001', tests.uid('owner@acme.test'), title,
  visibility::public.activity_visibility, 'open', 'published', 'open', '{"format":"singles"}'
from (values ('Public game', 'organization'), ('Group game', 'tribe')) publications (title, visibility);

select tests.login('applicant@directory.test');
select ok(exists(select 1 from public.notifications where type = 'chat_message'
    and payload->>'kind' = 'organization' and payload->>'conversation_name' = 'Acme'),
  'organization chat produces a named notification for members');
select ok(exists(select 1 from public.notifications where type = 'tribe_activity_published'
    and payload->>'activity_title' = 'Public game'),
  'approved members get activities visible to the organization in listed groups');
select is_empty(
  $$select 1 from public.notifications where type = 'tribe_activity_published'
    and payload->>'activity_title' = 'Group game'$$,
  'members outside the group do not get group-only activity notifications');

select tests.login('owner@acme.test');
select public.organization_action('00000000-0000-7000-8000-00000000a001', 'transfer',
  p_successor => tests.uid('applicant@directory.test'));
select is_empty(
  $$select id from public.conversations where kind = 'organization'$$,
  'the outgoing owner loses organization chat access');

select tests.login('applicant@directory.test');
select ok(exists(select 1 from public.notifications where type = 'organization_ownership_transferred')
  and (select my_role = 'owner' from public.organization_directory('00000000-0000-7000-8000-00000000a001')),
  'ownership transfer assigns the new owner and notifies them');

select is(
  (select category::text from public.organization_directory('00000000-0000-7000-8000-00000000a001')),
  'community', 'the directory returns the saved category');
select public.organization_action('00000000-0000-7000-8000-00000000a001', 'edit',
  p_name => 'Acme', p_listed => true);
select is(
  (select category::text from public.organization_directory('00000000-0000-7000-8000-00000000a001')),
  'community', 'an edit that omits category preserves it');
select public.organization_action('00000000-0000-7000-8000-00000000a001', 'edit',
  p_name => 'Acme', p_listed => true, p_update_category => true);
select is(
  (select category::text from public.organization_directory('00000000-0000-7000-8000-00000000a001')),
  null, 'the owner can clear an organization category');

select public.create_organization('Sports test', 'sports-directory-test', 'sports');
select public.create_organization('Uncategorized test', 'uncategorized-directory-test');
select is(
  (select created_by_me from public.organization_directory() where name = 'Sports test'),
  true, 'the directory identifies an organization created by the caller');
select is(
  (select created_by_me from public.organization_directory('00000000-0000-7000-8000-00000000a001')),
  false, 'transferring ownership does not make the new owner the creator');
select is(
  (select category::text from public.organization_directory() where name = 'Sports test'),
  'sports', 'creation stores the selected category');
select is(
  (select category::text from public.organization_directory() where name = 'Uncategorized test'),
  null, 'creation also accepts an omitted category');

select * from finish();
rollback;
