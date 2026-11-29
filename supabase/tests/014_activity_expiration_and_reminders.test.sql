begin;
\ir helpers/fixtures.psql

select plan(16);

insert into public.activities (id, organization_id, type_id, host_id, title, starts_at, ends_at, status, details)
select id::uuid, '00000000-0000-7000-8000-00000000a001', '00000000-0000-7000-8000-0000000c0001',
  tests.uid('mem1@acme.test'), title, starts_at, ends_at, status::public.activity_status, '{"format":"singles"}'::jsonb
from (values
  ('00000000-0000-7000-8000-0000000a1401', 'Expired at the boundary', now() - interval '1 hour', now(), 'published'),
  ('00000000-0000-7000-8000-0000000a1402', 'Started without an end', now() - interval '4 hours', null, 'published'),
  ('00000000-0000-7000-8000-0000000a1403', 'Starting in five', now() + interval '5 minutes', null, 'published'),
  ('00000000-0000-7000-8000-0000000a1404', 'Starts later', now() + interval '5 minutes 1 second', null, 'published'),
  ('00000000-0000-7000-8000-0000000a1405', 'Cancelled future activity', now() + interval '4 minutes', null, 'cancelled'),
  ('00000000-0000-7000-8000-0000000a1406', 'Starts right now', now(), null, 'published')
) as examples(id, title, starts_at, ends_at, status);

insert into public.activity_private_details (activity_id, details)
values ('00000000-0000-7000-8000-0000000a1401', '{"address":"An old private address"}');

insert into public.participations (activity_id, user_id, organization_id, status)
values
  ('00000000-0000-7000-8000-0000000a1403', tests.uid('mem2@acme.test'), '00000000-0000-7000-8000-00000000a001', 'going'),
  ('00000000-0000-7000-8000-0000000a1403', tests.uid('mem3@acme.test'), '00000000-0000-7000-8000-00000000a001', 'waitlisted'),
  ('00000000-0000-7000-8000-0000000a1403', tests.uid('guest@acme.test'), '00000000-0000-7000-8000-00000000a001', 'requested');

insert into public.activity_hosts (activity_id, user_id, role)
values ('00000000-0000-7000-8000-0000000a1403', tests.uid('admin@acme.test'), 'co_host');

select tests.login('mem1@acme.test');
select is((select count(*) from public.activities where id = '00000000-0000-7000-8000-0000000a1401'),
  0::bigint, 'activity is already hidden at the explicit end before the cron runs');
select is((select count(*) from public.activity_private_details where activity_id = '00000000-0000-7000-8000-0000000a1401'),
  0::bigint, 'private details become inaccessible at the same boundary');

select lives_ok($$
  select public.publish_activity_occurrences(jsonb_build_object(
    'organization_id', '00000000-0000-7000-8000-00000000a001',
    'type_id', '00000000-0000-7000-8000-0000000c0001',
    'title', 'Open activity with end only',
    'ends_at', now() + interval '1 hour',
    'location', '{"kind":"tbd"}'::jsonb,
    'visibility', 'organization',
    'min_participants', 2,
    'join_policy', 'open',
    'waitlist_enabled', true,
    'details', '{"format":"singles"}'::jsonb
  ), '{}'::timestamptz[], '{}'::jsonb, '{}'::uuid[]);
$$, 'host can publish an activity with an end but no start');
select ok(exists (
  select from public.activities where title = 'Open activity with end only' and schedule_kind = 'open'
    and starts_at is null and ends_at = now() + interval '1 hour'
), 'publication preserved the standalone end timestamp');

select tests.login('mem2@acme.test');
select throws_ok($$select public.join_activity('00000000-0000-7000-8000-0000000a1401')$$,
  '42501', 'activity not found', 'an expired activity rejects joins before the cron runs');
reset role;

select is(public.complete_past_activities(), 1, 'only the elapsed explicit end is marked for deletion');
select is(public.complete_past_activities(), 0, 'expiration can run repeatedly without deleting twice');
select ok(exists (
  select from public.activities where title = 'Expired at the boundary' and deleted_at = now() and status = 'completed'
), 'expiration uses a soft delete and completes the activity');
select ok(not exists (
  select from public.activity_private_details where activity_id = '00000000-0000-7000-8000-0000000a1401'
), 'expired private details are removed');
select ok(exists (
  select from public.activities where title = 'Started without an end' and status = 'published' and deleted_at is null
), 'an activity that started over three hours ago stays active without an end');

select is(private.notify_upcoming_activities(), 3, 'a reminder is created for hosts and going participants');
select results_eq(
  $$select user_id from public.notifications where type = 'activity_start_reminder' order by user_id$$,
  $$select tests.uid(email) from unnest(array['admin@acme.test', 'mem1@acme.test', 'mem2@acme.test']) as u(email)
    order by 1$$,
  'waitlisted and requested members receive no reminder'
);
select ok(not exists (
  select from public.notifications where type = 'activity_start_reminder'
    and (payload ->> 'activity_id' <> '00000000-0000-7000-8000-0000000a1403' or payload ->> 'minutes' <> '5')
), 'reminders target the correct activity and lead time');
delete from public.notifications where type = 'activity_start_reminder';
select is(private.notify_upcoming_activities(), 0, 'inbox deletion does not allow duplicate reminders');

update public.activities set starts_at = now() + interval '3 minutes'
where id = '00000000-0000-7000-8000-0000000a1403';
select is(private.notify_upcoming_activities(), 3, 'a rescheduled start can receive a new reminder');
select ok(not has_function_privilege('authenticated', 'private.notify_upcoming_activities()', 'execute'),
  'signed-in users cannot run the reminder job');

select * from finish();
rollback;
