begin;
\ir helpers/fixtures.psql

select plan(14);

insert into public.tribes (id, name, slug)
values ('00000000-0000-7000-8000-0000000a1004', 'Standalone group', 'standalone-group');

select tests.login('mem1@acme.test');
select public.join_tribe('00000000-0000-7000-8000-0000000a1004');
insert into public.activities (id, organization_id, type_id, host_id, title, starts_at, join_policy, details)
values
  ('00000000-0000-7000-8000-0000000a1001', '00000000-0000-7000-8000-00000000a001', '00000000-0000-7000-8000-0000000c0001',
   auth.uid(), 'Open game', now() + interval '2 hours', 'open', '{"format": "singles"}'),
  ('00000000-0000-7000-8000-0000000a1002', '00000000-0000-7000-8000-00000000a001', '00000000-0000-7000-8000-0000000c0001',
   auth.uid(), 'Approval game', now() + interval '2 hours', 'approval', '{"format": "singles"}');

insert into public.tribes (id, organization_id, name, slug, leader_id)
values ('00000000-0000-7000-8000-0000000a1003', '00000000-0000-7000-8000-00000000a001', 'Reportable group', 'reportable-group', auth.uid());

select is_empty(
  $$select 1 from public.notifications
    where payload->>'activity_id' in ('00000000-0000-7000-8000-0000000a1001', '00000000-0000-7000-8000-0000000a1002')$$,
  'creating activities does not notify their creator'
);
select is_empty(
  $$select 1 from public.notifications where payload->>'tribe_id' = '00000000-0000-7000-8000-0000000a1003'$$,
  'creating a group and becoming its leader does not notify its creator'
);

select tests.login('mem2@acme.test');
select public.join_activity('00000000-0000-7000-8000-0000000a1001');
select public.join_activity('00000000-0000-7000-8000-0000000a1002');
select public.join_tribe('00000000-0000-7000-8000-0000000a1004');

select tests.login('mem1@acme.test');
select ok(exists (select 1 from public.notifications where type = 'activity_joined'
  and payload @> '{"subject_name":"Open game"}' and read_at is null), 'the first join creates a named notification');
create temp table first_join as select id from public.notifications where type = 'activity_joined';
update public.notifications set read_at = now() where type = 'activity_joined';

select tests.login('mem3@acme.test');
select public.join_activity('00000000-0000-7000-8000-0000000a1001');
select public.join_activity('00000000-0000-7000-8000-0000000a1002');
select public.join_tribe('00000000-0000-7000-8000-0000000a1004');
select public.join_tribe('00000000-0000-7000-8000-0000000a1004');

insert into public.reports (organization_id, subject_type, subject_id, reporter_id, reason)
values
  ('00000000-0000-7000-8000-00000000a001', 'activity', '00000000-0000-7000-8000-0000000a1001', auth.uid(), 'Test activity report'),
  ('00000000-0000-7000-8000-00000000a001', 'tribe', '00000000-0000-7000-8000-0000000a1003', auth.uid(), 'Test group report');

select tests.login('mem1@acme.test');
select ok((select count(*) = 1 and bool_and(id = (select id from first_join) and read_at is null
  and (payload -> 'actors') @> jsonb_build_object(tests.uid('mem2@acme.test')::text, 'mem2', tests.uid('mem3@acme.test')::text, 'mem3'))
  from public.notifications where type = 'activity_joined'), 'the next join updates the same unread row and keeps both names');
select ok((select count(*) = 1 and bool_and(payload ->> 'subject_name' = 'Approval game'
  and (payload -> 'actors') @> jsonb_build_object(tests.uid('mem2@acme.test')::text, 'mem2', tests.uid('mem3@acme.test')::text, 'mem3'))
  from public.notifications where type = 'activity_join_request'), 'approval requests for one activity share one named notification');
select ok((select count(*) = 1 and bool_and(payload ->> 'subject_name' = 'Standalone group'
  and (payload -> 'actors') @> jsonb_build_object(tests.uid('mem2@acme.test')::text, 'mem2', tests.uid('mem3@acme.test')::text, 'mem3'))
  from public.notifications where type = 'tribe_joined'), 'a standalone group reuses its notification across distinct joins and retries');
select ok(not exists (select 1 from public.notifications where type in ('tribe_reported', 'activity_reported')),
  'regular members do not receive organization reports');

select tests.login('mem2@acme.test');
select ok(exists (select 1 from public.notifications where type = 'activity_joined'
  and payload ->> 'subject_name' = 'Open game')
  and not exists (select 1 from public.notifications where type = 'activity_join_request'),
  'an existing participant sees new participants while only hosts see requests');

select tests.login('mod@acme.test');
select ok(exists (select 1 from public.notifications where type = 'activity_reported'
  and payload ->> 'subject_name' = 'Open game' and payload ? 'report_id'), 'activity report names the activity for moderators');
select ok(exists (select 1 from public.notifications where type = 'tribe_reported'
  and payload ->> 'subject_name' = 'Reportable group' and payload ? 'report_id'), 'group report names the group for moderators');

reset role;
create table tests.dispatched_join_requests (actor_id text);
create or replace function private.dispatch_notification()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if new.type = 'activity_join_request' then
    insert into tests.dispatched_join_requests values (new.payload->>'actor_id');
  end if;
  return new;
end;
$$;

select tests.login('mem1@acme.test');
select is(public.decide_participation('00000000-0000-7000-8000-0000000a1002', tests.uid('mem2@acme.test'), false)::text,
  'declined', 'the host can decline the initial request');

select tests.login('mem2@acme.test');
select is(public.join_activity('00000000-0000-7000-8000-0000000a1002')::text,
  'requested', 'the same member can request again after being declined');

select tests.login('mem1@acme.test');
select is(
  (select status::text from public.participations where activity_id = '00000000-0000-7000-8000-0000000a1002'
    and user_id = tests.uid('mem2@acme.test')),
  'requested', 'the renewed request is visible to the host'
);

reset role;
select results_eq(
  $$select actor_id from tests.dispatched_join_requests$$,
  $$select tests.uid('mem2@acme.test')::text$$,
  'the recurring applicant triggers a fresh push from the grouped notification'
);

select * from finish();
rollback;
