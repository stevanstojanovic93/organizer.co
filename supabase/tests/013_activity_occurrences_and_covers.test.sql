begin;
\ir helpers/fixtures.psql

select plan(16);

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

select * from finish();
rollback;
