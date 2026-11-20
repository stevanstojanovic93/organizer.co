-- Private activities: visible only to hosts and invited people; moderators only after a
-- report; invitees can invite further colleagues; invites stay inside the organization.
begin;
\ir helpers/fixtures.psql

select plan(16);

-- mem1 hosts a private activity.
select tests.login('mem1@acme.test');
insert into public.activities (id, organization_id, type_id, host_id, title, starts_at, visibility, details)
values ('00000000-0000-7000-8000-0000000a0601', '00000000-0000-7000-8000-00000000a001', '00000000-0000-7000-8000-0000000c0001',
        tests.uid('mem1@acme.test'), 'Birthday surprise', now() + interval '1 day', 'invite', '{"format": "singles"}');

select ok(public.can_view_activity('00000000-0000-7000-8000-0000000a0601'), 'the host sees the private activity');

-- Not invited: members and moderators do not see it.
select tests.login('mem2@acme.test');
select ok(not public.can_view_activity('00000000-0000-7000-8000-0000000a0601'), 'a member who is not invited cannot see it');
select is((select count(*)::int from public.activities where id = '00000000-0000-7000-8000-0000000a0601'), 0,
  'it does not appear in the feed of uninvited members');

select tests.login('mod@acme.test');
select ok(not public.can_view_activity('00000000-0000-7000-8000-0000000a0601'), 'an org moderator does not see it without a report');
select tests.login('admin@acme.test');
select ok(not public.can_view_activity('00000000-0000-7000-8000-0000000a0601'), 'an org admin does not see it without a report');

-- Host invites mem2 (and themselves, which is ignored).
select tests.login('mem1@acme.test');
select is(public.invite_to_activity('00000000-0000-7000-8000-0000000a0601',
  array[tests.uid('mem2@acme.test'), tests.uid('mem1@acme.test')]), 1, 'the host invites a colleague; self-invites are skipped');
select is(public.invite_to_activity('00000000-0000-7000-8000-0000000a0601', array[tests.uid('mem2@acme.test')]), 0,
  'inviting the same person again changes nothing');
select throws_ok(
  format('select public.invite_to_activity(%L, array[%L]::uuid[])', '00000000-0000-7000-8000-0000000a0601', tests.uid('other@globex.test')),
  '42501', null, 'people from another organization cannot be invited');

select tests.login('mem2@acme.test');
select ok(public.can_view_activity('00000000-0000-7000-8000-0000000a0601'), 'the invitee sees the activity');
select ok(
  exists (select 1 from public.notifications where user_id = tests.uid('mem2@acme.test') and type = 'activity_invited'),
  'the invitee is notified');

-- Invitees can invite further colleagues.
select is(public.invite_to_activity('00000000-0000-7000-8000-0000000a0601', array[tests.uid('mem3@acme.test')]), 1,
  'an invitee invites another colleague');
select tests.login('mem3@acme.test');
select ok(public.can_view_activity('00000000-0000-7000-8000-0000000a0601'), 'the second-hand invitee sees the activity');

-- Uninvited people cannot invite.
select tests.login('guest@acme.test');
select throws_ok(
  format('select public.invite_to_activity(%L, array[%L]::uuid[])', '00000000-0000-7000-8000-0000000a0601', tests.uid('guest@acme.test')),
  '42501', null, 'someone who is not invited cannot invite');

-- An inviter can revoke only their own invites; the host can revoke any.
select tests.login('mem2@acme.test');
delete from public.activity_invites where activity_id = '00000000-0000-7000-8000-0000000a0601' and user_id = tests.uid('mem2@acme.test');
select ok(
  exists (select 1 from public.activity_invites where activity_id = '00000000-0000-7000-8000-0000000a0601' and user_id = tests.uid('mem2@acme.test')),
  'an invitee cannot delete an invite someone else sent');

-- After a report, moderators can see it.
select tests.login('mem3@acme.test');
insert into public.reports (organization_id, subject_type, subject_id, reporter_id, reason)
values ('00000000-0000-7000-8000-00000000a001', 'activity', '00000000-0000-7000-8000-0000000a0601', tests.uid('mem3@acme.test'), 'Inappropriate');

select tests.login('mod@acme.test');
select ok(public.can_view_activity('00000000-0000-7000-8000-0000000a0601'), 'a moderator sees a reported private activity');

-- Organization-wide activities stay visible to moderators as before.
select tests.login('mem1@acme.test');
insert into public.activities (id, organization_id, type_id, host_id, title, starts_at, details)
values ('00000000-0000-7000-8000-0000000a0602', '00000000-0000-7000-8000-00000000a001', '00000000-0000-7000-8000-0000000c0001',
        tests.uid('mem1@acme.test'), 'Open pikado', now() + interval '1 day', '{"format": "singles"}');
select tests.login('mod@acme.test');
select ok(public.can_view_activity('00000000-0000-7000-8000-0000000a0602'), 'moderators still see organization-wide activities');

select * from finish();
rollback;
