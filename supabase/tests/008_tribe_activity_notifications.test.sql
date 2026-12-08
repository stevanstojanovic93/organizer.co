begin;
\ir helpers/fixtures.psql

select plan(8);

update public.organization_members set status = 'suspended'
where organization_id = '00000000-0000-7000-8000-00000000a001' and user_id = tests.uid('mod@acme.test');

insert into public.tribes (id, organization_id, name, slug, leader_id)
values ('00000000-0000-7000-8000-0000000a0101', '00000000-0000-7000-8000-00000000a001',
        'Pikado Crew', 'pikado', tests.uid('mem1@acme.test'));

insert into public.tribe_members (tribe_id, organization_id, user_id, status)
select '00000000-0000-7000-8000-0000000a0101', '00000000-0000-7000-8000-00000000a001',
  tests.uid(email), status::public.tribe_member_status
from (values ('mem2@acme.test', 'active'), ('mem3@acme.test', 'active'),
  ('mod@acme.test', 'active'), ('admin@acme.test', 'requested')) members(email, status);

select tests.login('mem3@acme.test');
insert into public.notification_preferences (user_id, trigger, channel, enabled)
values (tests.uid('mem3@acme.test'), 'tribe_activity_published', 'in_app', false);

select tests.login('mem1@acme.test');
insert into public.activities (id, organization_id, tribe_id, type_id, host_id, title,
                               visibility, join_policy, status, schedule_kind, details)
select id::uuid, '00000000-0000-7000-8000-00000000a001', tribe_id::uuid,
  '00000000-0000-7000-8000-0000000c0001', tests.uid('mem1@acme.test'), title,
  visibility::public.activity_visibility, join_policy::public.join_policy,
  status::public.activity_status, 'open', '{"format": "singles"}'
from (values
  ('00000000-0000-7000-8000-0000000a0201', '00000000-0000-7000-8000-0000000a0101', 'Open game', 'tribe', 'open', 'published'),
  ('00000000-0000-7000-8000-0000000a0202', '00000000-0000-7000-8000-0000000a0101', 'Approval game', 'tribe', 'approval', 'published'),
  ('00000000-0000-7000-8000-0000000a0203', '00000000-0000-7000-8000-0000000a0101', 'Private game', 'invite', 'open', 'published'),
  ('00000000-0000-7000-8000-0000000a0204', null, 'Org game', 'organization', 'open', 'published'),
  ('00000000-0000-7000-8000-0000000a0205', '00000000-0000-7000-8000-0000000a0101', 'Draft game', 'tribe', 'open', 'draft')
) activities (id, tribe_id, title, visibility, join_policy, status);

select is_empty(
  $$select 1 from public.notifications where type = 'tribe_activity_published'$$,
  'the host does not see the recipient notification');

reset role;
select results_eq(
  $$select user_id, payload from public.notifications where type = 'tribe_activity_published'
    and organization_id = '00000000-0000-7000-8000-00000000a001'
    order by payload->>'activity_id'$$,
  $$select tests.uid('mem2@acme.test'), jsonb_build_object(
      'activity_id', activity_id,
      'tribe_id', '00000000-0000-7000-8000-0000000a0101',
      'activity_title', title)
    from (values
      ('00000000-0000-7000-8000-0000000a0201', 'Open game'),
      ('00000000-0000-7000-8000-0000000a0202', 'Approval game')
    ) activities(activity_id, title)
    order by activity_id$$,
  'only the eligible group member receives both publication notifications');

select tests.login('mem2@acme.test');
select is(
  (select count(*) from public.notifications where type = 'tribe_activity_published' and read_at is null),
  2::bigint, 'the recipient sees both unread notifications');
select ok(public.can_view_activity('00000000-0000-7000-8000-0000000a0201'), 'the recipient can open the activity');
select ok(public.can_view_activity('00000000-0000-7000-8000-0000000a0202'),
  'the recipient can open the activity that requires approval');
select is(public.join_activity('00000000-0000-7000-8000-0000000a0202')::text,
  'requested', 'publication notifications do not bypass host approval');

select public.join_activity('00000000-0000-7000-8000-0000000a0201');
select public.leave_activity('00000000-0000-7000-8000-0000000a0201');

select tests.login('mem1@acme.test');
update public.activities set title = 'Open game at 16:00' where id = '00000000-0000-7000-8000-0000000a0201';
update public.activities set status = 'published' where id = '00000000-0000-7000-8000-0000000a0205';

select tests.login('mem2@acme.test');
select is(
  (select count(*) from public.notifications where type = 'tribe_activity_published'
    and payload->>'activity_id' = '00000000-0000-7000-8000-0000000a0201'),
  1::bigint, 'capacity changes and edits do not repeat the notification');
select is(
  (select count(*) from public.notifications where type = 'tribe_activity_published'
    and payload->>'activity_id' = '00000000-0000-7000-8000-0000000a0205'),
  1::bigint, 'publishing a draft creates one unread activity notification');

select * from finish();
rollback;
