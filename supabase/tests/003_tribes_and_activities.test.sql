-- Tribes and activities: open by default (no approval), leaders manage membership,
-- capacity, waitlist and status rules hold.
begin;
\ir helpers/fixtures.psql

select plan(24);

-- Tribes ------------------------------------------------------------------------
select tests.login('mem1@acme.test');

select lives_ok(
  $$insert into public.tribes (id, organization_id, name, slug, join_policy, leader_id)
    values ('00000000-0000-7000-8000-0000000a0101', '00000000-0000-7000-8000-00000000a001', 'Pikado Crew', 'pikado', 'open', tests.uid('mem1@acme.test')),
           ('00000000-0000-7000-8000-0000000a0102', '00000000-0000-7000-8000-00000000a001', 'WoW Raiders', 'wow', 'approval', tests.uid('mem1@acme.test'))$$,
  'any member creates tribes without approval');

select is(
  (select role::text from public.tribe_members where tribe_id = '00000000-0000-7000-8000-0000000a0101' and user_id = tests.uid('mem1@acme.test')),
  'leader', 'the creator becomes the leader');

select ok(
  exists (select 1 from public.conversations c join public.conversation_members cm on cm.conversation_id = c.id
          where c.subject_id = '00000000-0000-7000-8000-0000000a0101' and cm.user_id = tests.uid('mem1@acme.test')),
  'the tribe has a chat and the leader is in it');

select throws_ok(
  $$update public.tribes set leader_id = tests.uid('mem2@acme.test') where id = '00000000-0000-7000-8000-0000000a0101'$$,
  '42501', null, 'leadership cannot be changed by a plain update');

select tests.login('guest@acme.test');
select throws_ok(
  $$insert into public.tribes (organization_id, name, slug, leader_id)
    values ('00000000-0000-7000-8000-00000000a001', 'Guest tribe', 'guest-tribe', tests.uid('guest@acme.test'))$$,
  '42501', null, 'guests cannot create tribes');

select tests.login('mem2@acme.test');
select is(public.join_tribe('00000000-0000-7000-8000-0000000a0101')::text, 'active', 'joining an open tribe is immediate');
select is(public.join_tribe('00000000-0000-7000-8000-0000000a0102', 'let me in')::text, 'requested', 'joining an approval tribe creates a request');

select tests.login('mem3@acme.test');
select throws_ok(
  format('select public.decide_tribe_request(%L, %L, true)', '00000000-0000-7000-8000-0000000a0102', tests.uid('mem2@acme.test')),
  '42501', null, 'a regular member cannot decide join requests');

select tests.login('mem1@acme.test');
select lives_ok(
  format('select public.decide_tribe_request(%L, %L, true)', '00000000-0000-7000-8000-0000000a0102', tests.uid('mem2@acme.test')),
  'the leader accepts a request');

select tests.login('mem2@acme.test');
select ok(public.is_tribe_member('00000000-0000-7000-8000-0000000a0102'), 'the accepted member is in the tribe');
select ok(
  exists (select 1 from public.notifications where user_id = tests.uid('mem2@acme.test') and type = 'tribe_request_accepted'),
  'the member is notified of the decision');

select tests.login('mem1@acme.test');
select throws_ok(
  $$select public.leave_tribe('00000000-0000-7000-8000-0000000a0101')$$,
  '42501', null, 'the leader cannot leave without transferring leadership');

-- Activities --------------------------------------------------------------------
select tests.login('mem1@acme.test');
insert into public.activities (id, organization_id, type_id, host_id, title, starts_at, min_participants, max_participants, details)
values ('00000000-0000-7000-8000-0000000a0201', '00000000-0000-7000-8000-00000000a001', '00000000-0000-7000-8000-0000000c0001',
        tests.uid('mem1@acme.test'), 'Pikado at 16:00', now() + interval '2 hours', 2, 2, '{"format": "singles"}');

select is((select status::text from public.activities where id = '00000000-0000-7000-8000-0000000a0201'), 'published',
  'a new activity is published at once');

select throws_ok(
  $$insert into public.activities (organization_id, type_id, host_id, title, starts_at, details)
    values ('00000000-0000-7000-8000-00000000a001', '00000000-0000-7000-8000-0000000c0001', tests.uid('mem1@acme.test'), 'Bad', now(), '{"format": "triples"}')$$,
  '22023', null, 'details must match the activity type schema');

select throws_ok(
  $$update public.activities set status = 'completed' where id = '00000000-0000-7000-8000-0000000a0201'$$,
  '42501', null, 'the host cannot set status directly');

select tests.login('mem2@acme.test');
select is(public.join_activity('00000000-0000-7000-8000-0000000a0201')::text, 'going', 'first joiner is going');
select is((select status::text from public.activities where id = '00000000-0000-7000-8000-0000000a0201'), 'full',
  'the activity is full when max is reached');

select tests.login('mem3@acme.test');
select is(public.join_activity('00000000-0000-7000-8000-0000000a0201')::text, 'waitlisted', 'the next joiner is waitlisted');

select tests.login('mem2@acme.test');
select public.leave_activity('00000000-0000-7000-8000-0000000a0201');
select tests.login('mem3@acme.test');
select is(
  (select status::text from public.participations where activity_id = '00000000-0000-7000-8000-0000000a0201' and user_id = tests.uid('mem3@acme.test')),
  'going', 'the waitlist is promoted when a spot frees');
select ok(
  exists (select 1 from public.conversation_members cm join public.conversations c on c.id = cm.conversation_id
          where c.subject_id = '00000000-0000-7000-8000-0000000a0201' and cm.user_id = tests.uid('mem3@acme.test')),
  'the promoted participant joins the activity chat');

select tests.login('mem1@acme.test');
select throws_ok($$select public.leave_activity('00000000-0000-7000-8000-0000000a0201')$$, '42501', null,
  'the host cannot leave their own activity');

-- Private details: only going participants
insert into public.activity_private_details (activity_id, details)
values ('00000000-0000-7000-8000-0000000a0201', '{"hostAddress": "Secret street 1"}');
select tests.login('mem2@acme.test');
select is_empty($$select 1 from public.activity_private_details$$, 'people who left cannot see private details');
select tests.login('mem3@acme.test');
select isnt_empty($$select 1 from public.activity_private_details$$, 'going participants see private details');

select tests.login('mem1@acme.test');
select public.cancel_activity('00000000-0000-7000-8000-0000000a0201', 'rain');
select is((select status::text from public.activities where id = '00000000-0000-7000-8000-0000000a0201'), 'cancelled',
  'the host can cancel');

select * from finish();
rollback;
