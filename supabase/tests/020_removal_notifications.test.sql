begin;
\ir helpers/fixtures.psql

select plan(4);

select tests.login('mem1@acme.test');
insert into public.tribes (id, organization_id, name, slug, leader_id, is_listed)
values ('00000000-0000-7000-8000-0000000a2001', '00000000-0000-7000-8000-00000000a001',
  'Archived group', 'archived-group', auth.uid(), false);

reset role;
insert into public.tribe_members (tribe_id, organization_id, user_id, status)
select '00000000-0000-7000-8000-0000000a2001', '00000000-0000-7000-8000-00000000a001', tests.uid(email),
  status::public.tribe_member_status
from (values ('mem2@acme.test', 'active'), ('mem3@acme.test', 'requested')) members(email, status);

select tests.login('mem1@acme.test');
insert into public.activities (id, organization_id, type_id, host_id, title, starts_at, max_participants, waitlist_enabled, details)
values ('00000000-0000-7000-8000-0000000a2002', '00000000-0000-7000-8000-00000000a001',
  '00000000-0000-7000-8000-0000000c0001', auth.uid(), 'Removed game', now() + interval '2 hours',
  2, true, '{"format":"singles"}');
select public.invite_to_activity('00000000-0000-7000-8000-0000000a2002',
  array[tests.uid('mem2@acme.test'), tests.uid('owner@acme.test'), tests.uid('admin@acme.test')]);

select tests.login('mem2@acme.test');
select public.respond_to_activity_invite('00000000-0000-7000-8000-0000000a2002', true);
select tests.login('admin@acme.test');
select public.respond_to_activity_invite('00000000-0000-7000-8000-0000000a2002', false);
select tests.login('mem3@acme.test');
select public.join_activity('00000000-0000-7000-8000-0000000a2002');

select tests.login('mem1@acme.test');
select public.archive_tribe('00000000-0000-7000-8000-0000000a2001');
select public.remove_activity('00000000-0000-7000-8000-0000000a2002');
reset role;

select results_eq(
  $$select user_id, payload->>'subject_name' from public.notifications where type = 'tribe_archived'$$,
  $$values (tests.uid('mem2@acme.test'), 'Archived group'::text)$$,
  'only the active group member gets a named archive announcement'
);
select results_eq(
  $$select user_id, payload->>'subject_name' from public.notifications where type = 'activity_cancelled' order by 1$$,
  $$select tests.uid(email), 'Removed game'::text
    from (values ('mem2@acme.test'), ('mem3@acme.test'), ('owner@acme.test')) members(email) order by 1$$,
  'withdrawn invitations, the host and unrelated users are excluded, while recipients are deduplicated'
);
select is(
  (select status::text from public.tribes where id = '00000000-0000-7000-8000-0000000a2001'),
  'archived', 'sending the announcement still archives the group'
);
select ok(
  (select deleted_at is not null from public.activities where id = '00000000-0000-7000-8000-0000000a2002'),
  'sending the cancellation still removes the activity'
);

select * from finish();
rollback;
