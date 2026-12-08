-- Leaders and tribe moderators add members directly; moderators handle message reports.
begin;
\ir helpers/fixtures.psql

select plan(16);

select tests.login('mem1@acme.test');
insert into public.tribes (id, organization_id, name, slug, join_policy, leader_id)
values ('00000000-0000-7000-8000-0000000a0701', '00000000-0000-7000-8000-00000000a001', 'Secret club', 'secret', 'invite', tests.uid('mem1@acme.test'));

select is(public.add_tribe_members('00000000-0000-7000-8000-0000000a0701', array[tests.uid('mem2@acme.test'), tests.uid('mem1@acme.test')]), 1,
  'the leader adds a colleague to an invite-only tribe; adding yourself is skipped');
select is(public.add_tribe_members('00000000-0000-7000-8000-0000000a0701', array[tests.uid('mem2@acme.test')]), 0,
  'adding an active member again changes nothing');
select throws_ok(
  format('select public.add_tribe_members(%L, array[%L]::uuid[])', '00000000-0000-7000-8000-0000000a0701', tests.uid('other@globex.test')),
  '42501', null, 'people from another organization cannot be added');

select tests.login('mem2@acme.test');
select ok(public.is_tribe_member('00000000-0000-7000-8000-0000000a0701'), 'the added colleague is an active member');
select ok(exists (select 1 from public.notifications where user_id = tests.uid('mem2@acme.test') and type = 'tribe_added'),
  'the added colleague is notified');
select throws_ok(
  format('select public.add_tribe_members(%L, array[%L]::uuid[])', '00000000-0000-7000-8000-0000000a0701', tests.uid('mem3@acme.test')),
  '42501', null, 'a regular tribe member cannot add people');

-- Message reports
select ok(
  (select count(*) from public.conversation_members cm join public.conversations c on c.id = cm.conversation_id
   where c.subject_id = '00000000-0000-7000-8000-0000000a0701' and cm.user_id = tests.uid('mem2@acme.test')) = 1,
  'the added member joins the tribe chat');
insert into public.messages (id, conversation_id, organization_id, author_id, body)
select '00000000-0000-7000-8000-0000000a0702', c.id, c.organization_id, tests.uid('mem2@acme.test'), 'hello'
from public.conversations c where c.subject_id = '00000000-0000-7000-8000-0000000a0701';

select tests.login('mem1@acme.test');
insert into public.message_reports (id, message_id, organization_id, reporter_id, reason)
values ('00000000-0000-7000-8000-0000000a0703', '00000000-0000-7000-8000-0000000a0702', '00000000-0000-7000-8000-00000000a001', tests.uid('mem1@acme.test'), 'spam');
select throws_ok(
  $$select public.handle_message_report('00000000-0000-7000-8000-0000000a0703', 'dismissed')$$,
  '42501', null, 'a member cannot handle message reports');

select tests.login('mod@acme.test');
select lives_ok($$select public.handle_message_report('00000000-0000-7000-8000-0000000a0703', 'dismissed')$$,
  'a moderator dismisses a message report');
select is((select status::text from public.message_reports where id = '00000000-0000-7000-8000-0000000a0703'), 'dismissed',
  'the report is dismissed');

select tests.login('mem1@acme.test');
select lives_ok(
  $$select public.create_tribe_with_members(
    '{"organization_id":"00000000-0000-7000-8000-00000000a001","name":"Initial roster","slug":"initial-roster",
      "join_policy":"invite","is_listed":false}',
    array[tests.uid('mem2@acme.test'), tests.uid('mem1@acme.test')]
  )$$,
  'an unlisted invite-only group can be created with initial members'
);
select throws_ok(
  $$select public.create_tribe_with_members(
    '{"organization_id":"00000000-0000-7000-8000-00000000a001","name":"Failed roster","slug":"failed-roster",
      "join_policy":"invite","is_listed":false}',
    array[tests.uid('other@globex.test')]
  )$$,
  '42501', null, 'invalid initial members fail creation'
);
select is_empty(
  $$select 1 from public.tribes where slug = 'failed-roster'$$,
  'a failed initial addition rolls back the new group'
);
select is(
  public.add_tribe_members((select id from public.tribes where slug = 'initial-roster'), array[tests.uid('mem3@acme.test')]),
  1, 'the details flow can add another member'
);
reset role;
select results_eq(
  $$select n.user_id, n.type from public.notifications n join public.tribes t on t.id::text = n.payload->>'tribe_id'
    where t.slug = 'initial-roster' order by n.user_id, n.type$$,
  $$select tests.uid(email), 'tribe_added'::text
    from (values ('mem2@acme.test'), ('mem3@acme.test')) added(email) order by 1$$,
  'only the added users receive one direct notification each'
);
select is(
  (select count(*) from public.tribe_members m join public.tribes t on t.id = m.tribe_id
    where t.slug = 'initial-roster' and m.status = 'active'),
  3::bigint, 'the creator and both selected members are active'
);

select * from finish();
rollback;
