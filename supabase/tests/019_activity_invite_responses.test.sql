begin;
\ir helpers/fixtures.psql

select plan(14);

select tests.login('mem1@acme.test');
insert into public.activities (
  id, organization_id, type_id, host_id, title, starts_at, visibility, join_policy,
  max_participants, waitlist_enabled, details
) values (
  '00000000-0000-7000-8000-0000000a1901', '00000000-0000-7000-8000-00000000a001',
  '00000000-0000-7000-8000-0000000c0001', auth.uid(), 'Invitation game', now() + interval '2 hours',
  'invite', 'approval', 2, true, '{"format":"singles"}'
);
select is(public.invite_to_activity('00000000-0000-7000-8000-0000000a1901',
  array[tests.uid('mem2@acme.test'), tests.uid('mem3@acme.test'), tests.uid('owner@acme.test')]),
  3, 'the publisher invites three people');

select tests.login('mem2@acme.test');
select lives_ok(
  $$select public.respond_to_activity_invite('00000000-0000-7000-8000-0000000a1901', true)$$,
  'an invitee can accept the publisher invitation'
);
select is((select status::text from public.participations where activity_id = '00000000-0000-7000-8000-0000000a1901'
  and user_id = auth.uid()), 'going', 'accepting a host invitation confirms attendance without another approval');
select lives_ok(
  $$select public.respond_to_activity_invite('00000000-0000-7000-8000-0000000a1901', true)$$,
  'retrying the same response succeeds'
);
select throws_ok(
  $$insert into public.activity_invites (activity_id, user_id, invited_by, accepted)
    values ('00000000-0000-7000-8000-0000000a1901', tests.uid('admin@acme.test'), auth.uid(), true)$$,
  '42501', null, 'an inviter cannot insert a pre-accepted invitation'
);
select public.invite_to_activity('00000000-0000-7000-8000-0000000a1901', array[tests.uid('admin@acme.test')]);

select tests.login('mem3@acme.test');
select public.respond_to_activity_invite('00000000-0000-7000-8000-0000000a1901', false);
select is((select accepted from public.activity_invites where activity_id = '00000000-0000-7000-8000-0000000a1901'
  and user_id = auth.uid()), false, 'the declined invitation is recorded');
select throws_ok(
  $$select public.join_activity('00000000-0000-7000-8000-0000000a1901')$$,
  '42501', null, 'a declined private invitation cannot be used to join'
);

select tests.login('owner@acme.test');
select public.respond_to_activity_invite('00000000-0000-7000-8000-0000000a1901', true);
select is((select status::text from public.participations where activity_id = '00000000-0000-7000-8000-0000000a1901'
  and user_id = auth.uid()), 'waitlisted', 'acceptance respects the waitlist when full');

select tests.login('admin@acme.test');
select public.respond_to_activity_invite('00000000-0000-7000-8000-0000000a1901', true);
select is((select status::text from public.participations where activity_id = '00000000-0000-7000-8000-0000000a1901'
  and user_id = auth.uid()), 'requested', 'an invitation from a participant does not override host approval');

select tests.login('mod@acme.test');
select throws_ok(
  $$select public.respond_to_activity_invite('00000000-0000-7000-8000-0000000a1901', true)$$,
  '42501', null, 'an uninvited member cannot respond');

select tests.login('mem1@acme.test');
select results_eq(
  $$select type, payload->>'actor_name' from public.notifications
    where payload->>'activity_id' = '00000000-0000-7000-8000-0000000a1901'
    order by type, payload->>'actor_name'$$,
  $$values ('activity_invite_accepted'::text, 'admin'::text), ('activity_invite_accepted', 'mem2'),
    ('activity_invite_accepted', 'owner'), ('activity_invite_declined', 'mem3')$$,
  'the publisher receives exactly one response notification per invitee and no duplicate join event'
);
reset role;
select is_empty(
  $$select 1 from public.notifications
    where type in ('activity_invite_accepted', 'activity_invite_declined') and user_id <> tests.uid('mem1@acme.test')$$,
  'responses are addressed to the publisher'
);

select tests.login('mem1@acme.test');
insert into public.tribes (id, organization_id, name, slug, leader_id, is_listed)
values ('00000000-0000-7000-8000-0000000a1902', '00000000-0000-7000-8000-00000000a001',
  'Inviting group', 'inviting-group', auth.uid(), false);
insert into public.activities (
  id, organization_id, tribe_id, type_id, host_id, title, starts_at, visibility, join_policy, details
) values (
  '00000000-0000-7000-8000-0000000a1903', '00000000-0000-7000-8000-00000000a001',
  '00000000-0000-7000-8000-0000000a1902', '00000000-0000-7000-8000-0000000c0001',
  auth.uid(), 'Group invitation game', now() + interval '2 hours', 'tribe', 'approval', '{"format":"singles"}'
);
select public.invite_to_activity('00000000-0000-7000-8000-0000000a1903', array[tests.uid('mem2@acme.test')]);
select tests.login('mem2@acme.test');
select ok(
  public.can_view_activity('00000000-0000-7000-8000-0000000a1903')
    and not public.can_view_tribe('00000000-0000-7000-8000-0000000a1902')
    and not public.can_invite_to_activity('00000000-0000-7000-8000-0000000a1903'),
  'a group activity invite opens the activity without granting access to the group or forwarding rights'
);
select tests.login('mem3@acme.test');
select ok(not public.can_view_activity('00000000-0000-7000-8000-0000000a1903'),
  'the group activity remains hidden from uninvited nonmembers');

select * from finish();
rollback;
