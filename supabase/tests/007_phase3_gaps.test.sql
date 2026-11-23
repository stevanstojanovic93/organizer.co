-- Capacity changes, member cleanup, suspend/restore, archiving tribes, domain backfill.
begin;
\ir helpers/fixtures.psql

select plan(26);

-- 1. Raising capacity promotes the waitlist ---------------------------------------------
select tests.login('mem1@acme.test');
insert into public.activities (id, organization_id, type_id, host_id, title, starts_at, min_participants, max_participants, details)
values ('00000000-0000-7000-8000-0000000a0801', '00000000-0000-7000-8000-00000000a001', '00000000-0000-7000-8000-0000000c0001',
        tests.uid('mem1@acme.test'), 'Small game', now() + interval '1 day', 2, 2, '{"format": "singles"}');
select tests.login('mem2@acme.test');
select is(public.join_activity('00000000-0000-7000-8000-0000000a0801')::text, 'going', 'mem2 takes the last spot');
select tests.login('mem3@acme.test');
select is(public.join_activity('00000000-0000-7000-8000-0000000a0801')::text, 'waitlisted', 'mem3 is waitlisted');

select tests.login('mem1@acme.test');
update public.activities set max_participants = 3 where id = '00000000-0000-7000-8000-0000000a0801';
select is((select status::text from public.participations where activity_id = '00000000-0000-7000-8000-0000000a0801' and user_id = tests.uid('mem3@acme.test')),
  'going', 'raising capacity moves the waitlisted person to going');
select is((select status::text from public.activities where id = '00000000-0000-7000-8000-0000000a0801'), 'full', 'status is recalculated');

-- 2. Removing a member frees spots and cancels what they host ------------------------------
select tests.login('mem3@acme.test');
insert into public.activities (id, organization_id, type_id, host_id, title, starts_at, details)
values ('00000000-0000-7000-8000-0000000a0802', '00000000-0000-7000-8000-00000000a001', '00000000-0000-7000-8000-0000000c0001',
        tests.uid('mem3@acme.test'), 'Hosted by mem3', now() + interval '2 days', '{"format": "singles"}');
select tests.login('mem2@acme.test');
select is(public.join_activity('00000000-0000-7000-8000-0000000a0802')::text, 'going', 'mem2 joins the activity mem3 hosts');

select tests.login('admin@acme.test');
select lives_ok(format('select public.remove_member(%L, %L)', '00000000-0000-7000-8000-00000000a001', tests.uid('mem3@acme.test')),
  'an admin removes mem3');
select is((select status::text from public.activities where id = '00000000-0000-7000-8000-0000000a0802'), 'cancelled',
  'the activity mem3 hosted is cancelled');
select is((select status::text from public.participations where activity_id = '00000000-0000-7000-8000-0000000a0801' and user_id = tests.uid('mem3@acme.test')),
  'left', 'mem3 no longer takes a spot');
select tests.login('mem2@acme.test');
select ok(exists (select 1 from public.notifications where user_id = tests.uid('mem2@acme.test') and type = 'activity_cancelled'),
  'people going to the cancelled activity are notified');
select tests.login('admin@acme.test');

-- 3. Suspend and restore -------------------------------------------------------------------
select lives_ok(format('select public.set_member_status(%L, %L, %L)', '00000000-0000-7000-8000-00000000a001', tests.uid('mem2@acme.test'), 'suspended'),
  'an admin suspends a member');
select tests.login('mem2@acme.test');
select ok(not public.is_active_member('00000000-0000-7000-8000-00000000a001'), 'a suspended member has no access');
select tests.login('mod@acme.test');
select throws_ok(format('select public.set_member_status(%L, %L, %L)', '00000000-0000-7000-8000-00000000a001', tests.uid('mem2@acme.test'), 'active'),
  '42501', null, 'moderators cannot restore members');
select tests.login('admin@acme.test');
select lives_ok(format('select public.set_member_status(%L, %L, %L)', '00000000-0000-7000-8000-00000000a001', tests.uid('mem2@acme.test'), 'active'),
  'an admin restores the member');

-- 4. Archiving a tribe ---------------------------------------------------------------------
select tests.login('mem1@acme.test');
insert into public.tribes (id, organization_id, name, slug, leader_id)
values ('00000000-0000-7000-8000-0000000a0803', '00000000-0000-7000-8000-00000000a001', 'Bad tribe', 'bad', tests.uid('mem1@acme.test'));
select tests.login('mod@acme.test');
select throws_ok($$select public.archive_tribe('00000000-0000-7000-8000-0000000a0803')$$, '42501', null,
  'a moderator cannot archive an unreported tribe');
insert into public.reports (organization_id, subject_type, subject_id, reporter_id, reason)
values ('00000000-0000-7000-8000-00000000a001', 'tribe', '00000000-0000-7000-8000-0000000a0803', tests.uid('mod@acme.test'), 'spam');
select lives_ok($$select public.archive_tribe('00000000-0000-7000-8000-0000000a0803', 'spam')$$, 'a moderator archives a reported tribe');

select tests.login('mod@acme.test');
insert into public.tribes (id, organization_id, name, slug, leader_id, created_by)
values ('00000000-0000-7000-8000-0000000a0805', '00000000-0000-7000-8000-00000000a001', 'Transferred group', 'transferred',
  auth.uid(), tests.uid('mem2@acme.test'));
select is((select created_by from public.tribes where slug = 'transferred'), auth.uid(),
  'the group records its creator from the authenticated insert');
select tests.login('admin@acme.test');
select public.join_tribe('00000000-0000-7000-8000-0000000a0805');
select tests.login('mod@acme.test');
select public.transfer_tribe_leadership('00000000-0000-7000-8000-0000000a0805', tests.uid('admin@acme.test'));
select tests.login('admin@acme.test');
select throws_ok($$update public.tribes set created_by = auth.uid() where slug = 'transferred'$$,
  '42501', null, 'the new leader cannot claim creatorship');
select throws_ok($$update public.tribes set status = 'archived' where slug = 'transferred'$$,
  '42501', null, 'the new leader cannot bypass deletion checks through a direct update');
select throws_ok($$select public.archive_tribe('00000000-0000-7000-8000-0000000a0805')$$,
  '42501', null, 'transferring leadership does not transfer deletion rights');
select tests.login('mod@acme.test');
select lives_ok($$select public.archive_tribe('00000000-0000-7000-8000-0000000a0805')$$,
  'the original creator can delete a group after transferring leadership');

select tests.login('mem1@acme.test');
insert into public.tribes (id, organization_id, name, slug, leader_id)
values ('00000000-0000-7000-8000-0000000a0806', '00000000-0000-7000-8000-00000000a001', 'Member group', 'member-group', auth.uid());
select lives_ok($$select public.archive_tribe('00000000-0000-7000-8000-0000000a0806')$$,
  'a member can delete their own group');

-- 5. Domain verification adds earlier sign-ups -----------------------------------------------
reset role;
select tests.create_user('early@newco.test');
insert into public.organization_domains (id, organization_id, domain)
values ('00000000-0000-7000-8000-0000000a0804', '00000000-0000-7000-8000-00000000a001', 'newco.test');
update public.organization_domains set verified_at = now() where id = '00000000-0000-7000-8000-0000000a0804';
select ok(exists (select 1 from public.organization_members where organization_id = '00000000-0000-7000-8000-00000000a001' and user_id = tests.uid('early@newco.test')),
  'a colleague who signed up before verification joins the organization');

-- 6. Report a person and invite an administrator -----------------------------------------
select tests.login('mem1@acme.test');
select lives_ok(format(
  'insert into public.reports (organization_id, subject_type, subject_id, reporter_id, reason) values (%L, %L, %L, %L, %L)',
  '00000000-0000-7000-8000-00000000a001', 'user', tests.uid('mem2@acme.test'), tests.uid('mem1@acme.test'), 'Inappropriate conduct'
), 'a member can report another member');
select tests.login('mod@acme.test');
select ok(exists (
  select 1 from public.reports
  where organization_id = '00000000-0000-7000-8000-00000000a001'
    and subject_type = 'user' and subject_id = tests.uid('mem2@acme.test') and status = 'open'
), 'the moderator can see the open report');
select tests.login('admin@acme.test');
select lives_ok($$select public.create_invitation('00000000-0000-7000-8000-00000000a001', 'new-admin@invite.test', 'admin')$$,
  'an admin can create an admin invitation');
select is((select role::text from public.invitations
  where organization_id = '00000000-0000-7000-8000-00000000a001' and email = 'new-admin@invite.test'),
  'admin', 'the invitation stores the admin role');

select * from finish();
rollback;
