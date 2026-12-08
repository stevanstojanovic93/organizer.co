begin;
\ir helpers/fixtures.psql

select plan(23);

create function tests.series_template(p_cover text)
returns jsonb language sql as $$
  select jsonb_build_object(
    'organization_id', '00000000-0000-7000-8000-00000000a001',
    'type_id', '00000000-0000-7000-8000-0000000c0001',
    'title', 'Private test series',
    'visibility', 'invite',
    'starts_at', '2030-01-01T18:00:00Z',
    'ends_at', '2030-01-01T19:30:00Z',
    'location', '{"kind":"tbd"}'::jsonb,
    'min_participants', 1,
    'join_policy', 'invite',
    'waitlist_enabled', false,
    'details', '{"format":"singles"}'::jsonb,
    'cover_path', p_cover
  );
$$;

select tests.login('mem1@acme.test');
-- Storage uses INSERT RETURNING before the app can attach the upload.
select lives_ok(
  $$insert into storage.objects (bucket_id, name, owner_id)
    values ('covers', auth.uid() || '/series.jpg', auth.uid()::text) returning id$$,
  'the uploader can upload a cover before publication'
);
select lives_ok(
  $$insert into public.tribes (organization_id, name, slug, leader_id, cover_path)
    values ('00000000-0000-7000-8000-00000000a001', 'Covered group', 'covered-group',
      auth.uid(), auth.uid() || '/series.jpg')$$,
  'a group can be created with the uploaded cover'
);
-- Leave the cover attached only to the private activity for the visibility assertions.
update public.tribes set cover_path = null where slug = 'covered-group';

select ok(
  public.publish_activity_occurrences(
    tests.series_template(tests.uid('mem1@acme.test') || '/series.jpg'),
    array['2030-01-01 18:00Z', '2030-01-08 18:00Z']::timestamptz[],
    '{"notes":"Bring a racket"}',
    array[tests.uid('mem2@acme.test')]
  ) is not null,
  'publication returns the first occurrence'
);

select is(
  (select count(*)::integer from public.activities where title = 'Private test series' and ends_at - starts_at = interval '90 minutes'),
  2, 'both occurrences preserve the activity duration'
);
select is(
  (select count(*)::integer from public.activity_private_details where details ->> 'notes' = 'Bring a racket'),
  2, 'private details are saved for both occurrences'
);

select throws_ok(
  format('select public.publish_activity_occurrences(tests.series_template(null) || jsonb_build_object(''starts_at'', ''2030-01-15 18:00Z'', ''ends_at'', null),
    array[''2030-01-15 18:00Z'', ''2030-01-22 18:00Z'']::timestamptz[], ''{}'', array[%L]::uuid[])',
    tests.uid('other@globex.test')),
  '42501', null, 'an out-of-organization invitation fails the publication'
);
select is((select count(*)::integer from public.activities where title = 'Private test series'), 2,
  'a failed publication leaves no partial occurrences');

select tests.login('mem2@acme.test');
select is((select count(*)::integer from public.activities where title = 'Private test series'), 2,
  'both occurrences are visible to the invited colleague');
select ok(exists (select 1 from storage.objects where bucket_id = 'covers' and name like '%/series.jpg'),
  'the invitee can read the series cover');

select tests.login('mem3@acme.test');
select ok(not exists (select 1 from storage.objects where bucket_id = 'covers' and name like '%/series.jpg'),
  'an uninvited colleague cannot read the private cover');
select throws_ok(
  format('select public.publish_activity_occurrences(tests.series_template(%L) || jsonb_build_object(''starts_at'', ''2030-01-15 18:00Z'', ''ends_at'', null),
    array[''2030-01-15 18:00Z'']::timestamptz[], ''{}'', ''{}'')',
    tests.uid('mem1@acme.test') || '/series.jpg'),
  '42501', null, 'another user cannot republish a foreign storage path');

select tests.login('mem1@acme.test');
select ok(public.publish_activity_occurrences(
  tests.series_template(null) || '{"title":"Open activity","starts_at":null,"ends_at":null}',
  '{}'::timestamptz[], '{}'::jsonb, '{}'::uuid[]
) is not null, 'a single activity can still be published without a start time');
select ok(exists (
  select 1 from public.activities where title = 'Open activity' and starts_at is null and schedule_kind = 'open'
), 'a publication without a start time is stored as an open schedule');

select tests.login('admin@acme.test');
select throws_ok(
  $$select public.remove_activity((select id from public.activities where title = 'Open activity'))$$,
  '42501', null, 'an admin cannot delete an activity by another creator without a report'
);
select tests.login('mem1@acme.test');
select lives_ok(
  $$select public.remove_activity((select id from public.activities where title = 'Open activity'))$$,
  'a member can delete their own activity'
);
select tests.login('admin@acme.test');
select public.publish_activity_occurrences(
  tests.series_template(null) || '{"title":"Admin activity","starts_at":null,"ends_at":null}',
  '{}'::timestamptz[], '{}'::jsonb, '{}'::uuid[]
);
select lives_ok(
  $$select public.remove_activity((select id from public.activities where title = 'Admin activity'))$$,
  'an admin can delete their own activity'
);

reset role;
update public.organization_members set status = 'suspended'
where organization_id = '00000000-0000-7000-8000-00000000a001' and user_id = tests.uid('mod@acme.test');

select tests.login('mem3@acme.test');
insert into public.notification_preferences (user_id, trigger, channel, enabled)
values (tests.uid('mem3@acme.test'), 'organization_activity_published', 'in_app', false);

select tests.login('mem1@acme.test');
select public.publish_activity_occurrences(
  tests.series_template(null) || '{"title":"Unannounced activity","visibility":"organization","join_policy":"open"}',
  array['2030-01-01 18:00Z']::timestamptz[], '{}'::jsonb, '{}'::uuid[]
);
select public.publish_activity_occurrences(
  tests.series_template(null) || '{"title":"Private opt-in","notify_organization":true}',
  array['2030-01-01 18:00Z']::timestamptz[], '{}'::jsonb, array[tests.uid('mem2@acme.test')]
);
select public.publish_activity_occurrences(
  tests.series_template(null) || jsonb_build_object('title', 'Group opt-in', 'visibility', 'organization',
    'join_policy', 'open', 'notify_organization', true,
    'tribe_id', (select id from public.tribes where slug = 'covered-group')),
  array['2030-01-01 18:00Z']::timestamptz[], '{}'::jsonb, '{}'::uuid[]
);
reset role;
select is_empty(
  $$select 1 from public.notifications where type = 'organization_activity_published'$$,
  'default, private and group publications do not broadcast to the organization'
);
select ok(exists (
  select 1 from public.notifications n join public.activities a on a.id::text = n.payload->>'activity_id'
  where n.type = 'activity_invited' and n.user_id = tests.uid('mem2@acme.test') and a.title = 'Private opt-in'
), 'private invitees still receive their activity invitation');

select tests.login('mem1@acme.test');
select public.publish_activity_occurrences(
  tests.series_template(null) || '{"title":"Announced series","visibility":"organization","join_policy":"approval","notify_organization":true}',
  array['2030-01-01 18:00Z', '2030-01-08 18:00Z']::timestamptz[], '{}'::jsonb, '{}'::uuid[]
);
select is(
  (select count(*)::integer from public.activities where title = 'Announced series'),
  2, 'the announcement does not change the number of occurrences'
);
update public.activities set description = 'Edited afterward' where title = 'Announced series';

reset role;
select results_eq(
  $$select user_id from public.notifications where type = 'organization_activity_published' order by user_id$$,
  $$select tests.uid(email) from (values ('owner@acme.test'), ('admin@acme.test'),
      ('mem2@acme.test'), ('guest@acme.test')) recipients(email) order by 1$$,
  'one announcement per active eligible member, excluding host, opt-out and other organization'
);
select results_eq(
  $$select distinct payload->>'activity_id' from public.notifications where type = 'organization_activity_published'$$,
  $$select id::text from public.activities where title = 'Announced series' and starts_at = '2030-01-01 18:00Z'$$,
  'the announcement links to the first occurrence'
);

insert into public.activity_types (key) values ('freeform') on conflict do nothing;
insert into public.offices (organization_id, name) values ('00000000-0000-7000-8000-00000000a001', 'Test HQ');
update public.organization_members set office_id = (select id from public.offices where name = 'Test HQ')
where user_id in (tests.uid('mem2@acme.test'), tests.uid('mem3@acme.test'));
insert into public.tribe_members (tribe_id, organization_id, user_id)
select id, organization_id, tests.uid('admin@acme.test') from public.tribes where slug = 'covered-group';

select tests.login('mem1@acme.test');
select public.publish_activity_occurrences(
  tests.series_template(null) || jsonb_build_object('title', audience.title, 'visibility', 'organization',
    'type_id', (select id from public.activity_types where organization_id is null and key = 'freeform'),
    'details', '{}'::jsonb, audience.target, audience.id),
  array['2030-01-01 18:00Z', '2030-01-08 18:00Z']::timestamptz[], '{}', '{}')
from (
  select 'Office series' as title, 'notify_office_id' as target, id from public.offices where name = 'Test HQ'
  union all
  select 'Team series', 'notify_team_id', id from public.tribes where slug = 'covered-group'
) audience;

reset role;
select results_eq(
  $$select user_id from public.notifications where type = 'organization_activity_published' and payload->>'activity_title' = 'Office series'$$,
  $$select tests.uid('mem2@acme.test')$$, 'only the eligible office member receives one announcement');
select results_eq(
  $$select user_id from public.notifications where type = 'organization_activity_published' and payload->>'activity_title' = 'Team series'$$,
  $$select tests.uid('admin@acme.test')$$, 'only the eligible team member receives one announcement');

select * from finish();
rollback;
