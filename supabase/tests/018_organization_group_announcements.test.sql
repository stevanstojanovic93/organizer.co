begin;
\ir helpers/fixtures.psql

select plan(3);

update public.organization_members set status = 'suspended'
where user_id = tests.uid('mod@acme.test');

select tests.login('mem3@acme.test');
insert into public.notification_preferences (user_id, trigger, channel, enabled)
values (auth.uid(), 'organization_group_created', 'in_app', false);

select tests.login('mem1@acme.test');
insert into public.tribes (id, organization_id, name, slug, leader_id, is_listed, join_policy)
values
  ('00000000-0000-7000-8000-0000000a1801', '00000000-0000-7000-8000-00000000a001',
    'Listed approval group', 'listed-approval-group', auth.uid(), true, 'approval'),
  ('00000000-0000-7000-8000-0000000a1802', '00000000-0000-7000-8000-00000000a001',
    'Unlisted group', 'unlisted-group', auth.uid(), false, 'open');

select is_empty(
  $$select 1 from public.notifications where type = 'organization_group_created'$$,
  'the creator receives no announcement'
);

update public.tribes set name = 'Renamed listed group' where id = '00000000-0000-7000-8000-0000000a1801';
update public.tribes set is_listed = true where id = '00000000-0000-7000-8000-0000000a1802';

reset role;
insert into public.tribes (name, slug) values ('Standalone group', 'standalone-announcement-test');

select results_eq(
  $$select user_id from public.notifications where type = 'organization_group_created' order by user_id$$,
  $$select tests.uid(email) from (values ('owner@acme.test'), ('admin@acme.test'),
      ('mem2@acme.test'), ('guest@acme.test')) recipients(email) order by 1$$,
  'only eligible active organization members receive one announcement for the listed group'
);
select results_eq(
  $$select distinct payload from public.notifications where type = 'organization_group_created'$$,
  $$select jsonb_build_object('tribe_id', '00000000-0000-7000-8000-0000000a1801',
      'subject_name', 'Listed approval group')$$,
  'the announcement names and opens the group listed at creation'
);

select * from finish();
rollback;
