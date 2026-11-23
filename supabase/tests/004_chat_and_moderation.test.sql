-- Chat access and moderation: only members write, authors edit, moderators act only on
-- reported content, roles are protected.
begin;
\ir helpers/fixtures.psql

select plan(31);

select tests.login('mem1@acme.test');
insert into public.tribes (id, organization_id, name, slug, leader_id)
values ('00000000-0000-7000-8000-0000000a0301', '00000000-0000-7000-8000-00000000a001', 'Lunch Club', 'lunch', tests.uid('mem1@acme.test'));
insert into public.messages (id, conversation_id, author_id, body)
select '00000000-0000-7000-8000-0000000a0401', id, tests.uid('mem1@acme.test'), 'Welcome!'
from public.conversations where subject_id = '00000000-0000-7000-8000-0000000a0301';
select id as lunch_conv from public.conversations where subject_id = '00000000-0000-7000-8000-0000000a0301' \gset

insert into public.activities (id, organization_id, type_id, host_id, title, starts_at, details)
values ('00000000-0000-7000-8000-0000000a0501', '00000000-0000-7000-8000-00000000a001', '00000000-0000-7000-8000-0000000c0001',
        tests.uid('mem1@acme.test'), 'Unreported game', now() + interval '1 day', '{"format": "doubles"}');

-- Chat
select tests.login('mem2@acme.test');
select is_empty($$select 1 from public.messages$$, 'non-members cannot read a tribe chat');
select throws_ok(
  format('insert into public.messages (conversation_id, author_id, body) values (%L, tests.uid(%L), %L)', :'lunch_conv', 'mem2@acme.test', 'hi'),
  '42501', null, 'non-members cannot write in a tribe chat');
select throws_ok(format('select public.set_chat_view(%L, %L, true)', :'lunch_conv', '00000000-0000-7000-8000-00000000d001'),
  '42501', null, 'non-members cannot register as chat viewers');

select is(public.join_tribe('00000000-0000-7000-8000-0000000a0301')::text, 'active', 'members join the open tribe');
select isnt_empty($$select 1 from public.messages$$, 'after joining, members read the chat');
select lives_ok(
  $$insert into public.messages (id, conversation_id, author_id, body)
    select '00000000-0000-7000-8000-0000000a0402', id, tests.uid('mem2@acme.test'), 'Hello!' from public.conversations where subject_id = '00000000-0000-7000-8000-0000000a0301'$$,
  'members write in the chat');

select is_empty(
  $$update public.messages set body = 'hacked' where id = '00000000-0000-7000-8000-0000000a0401' returning 1$$,
  'members cannot edit others'' messages');

select lives_ok(
  $$update public.messages set body = 'Hello all!' where id = '00000000-0000-7000-8000-0000000a0402'$$,
  'authors edit their own messages');
select isnt((select edited_at from public.messages where id = '00000000-0000-7000-8000-0000000a0402'), null, 'edits are marked');

select throws_ok($$select public.delete_message('00000000-0000-7000-8000-0000000a0401')$$, '42501', null,
  'members cannot delete others'' messages');

select tests.login('mem1@acme.test');
select throws_ok($$select public.delete_message('00000000-0000-7000-8000-0000000a0402')$$, '42501', null,
  'a tribe leader cannot delete someone else’s message');
select lives_ok($$select public.delete_message('00000000-0000-7000-8000-0000000a0401')$$, 'the author can delete their message');
select is((select count(*)::integer from public.notifications where type = 'chat_message'
  and payload ->> 'message_id' = '00000000-0000-7000-8000-0000000a0402'), 1, 'a member outside the chat gets a notification');
select public.set_chat_view(:'lunch_conv', '00000000-0000-7000-8000-00000000d001', true, '00000000-0000-7000-8000-0000000a0402');
select is((select last_read_at from public.conversation_members where conversation_id = :'lunch_conv'
  and user_id = tests.uid('mem1@acme.test')),
  (select created_at from public.messages where id = '00000000-0000-7000-8000-0000000a0402'),
  'opening a message advances the read receipt');
select is((select count(*)::integer from public.notifications where type = 'chat_message' and read_at is null), 0,
  'opening a message clears its unread notification');
select public.set_chat_view(:'lunch_conv', '00000000-0000-7000-8000-00000000d002', true);
select public.set_chat_view(:'lunch_conv', '00000000-0000-7000-8000-00000000d001', false);

select tests.login('mem2@acme.test');
select is((select count(*)::integer from public.notifications where type = 'chat_message'
  and payload ->> 'message_id' = '00000000-0000-7000-8000-0000000a0402'), 0, 'the author does not get their own notification');
select isnt((select last_read_at from public.conversation_members where conversation_id = :'lunch_conv'
  and user_id = tests.uid('mem1@acme.test')), null, 'the sender can see the other member’s receipt');
insert into public.messages (id, conversation_id, author_id, body)
values ('00000000-0000-7000-8000-0000000a0403', :'lunch_conv', tests.uid('mem2@acme.test'), 'Still watching');

select tests.login('mem1@acme.test');
select is((select count(*)::integer from public.notifications where type = 'chat_message'
  and payload ->> 'message_id' = '00000000-0000-7000-8000-0000000a0403'), 0, 'another open device still suppresses notifications');
select public.set_chat_view(:'lunch_conv', '00000000-0000-7000-8000-00000000d002', false);
insert into public.message_reports (message_id, organization_id, reporter_id, reason)
values ('00000000-0000-7000-8000-0000000a0402', '00000000-0000-7000-8000-00000000a001', tests.uid('mem1@acme.test'), 'spam');
select throws_ok($$select public.remove_reported_message('00000000-0000-7000-8000-0000000a0402')$$,
  '42501', null, 'the moderation action is reserved for organization moderators');

select tests.login('mem2@acme.test');
insert into public.messages (id, conversation_id, author_id, body, created_at)
values ('00000000-0000-7000-8000-0000000a0404', :'lunch_conv', tests.uid('mem2@acme.test'), 'After closing', now() + interval '1 second');
select tests.login('mem1@acme.test');
select is((select count(*)::integer from public.notifications where type = 'chat_message' and read_at is null
  and payload ->> 'message_id' = '00000000-0000-7000-8000-0000000a0404'), 1, 'new messages notify after all views close');
select public.set_chat_view(:'lunch_conv', '00000000-0000-7000-8000-00000000d001', true, '00000000-0000-7000-8000-0000000a0402');
select is((select count(*)::integer from public.notifications where type = 'chat_message' and read_at is null), 1,
  'marking an older message read does not clear a newer notification');
select public.dismiss_conversation(:'lunch_conv', now());
select is((select count(*)::integer from public.notifications where type = 'chat_message' and read_at is null), 1,
  'dismissing through an older message keeps newer unread messages in the badge');
select public.dismiss_conversation(:'lunch_conv', now() + interval '1 second');
select is((select count(*)::integer from public.notifications where type = 'chat_message' and read_at is null), 0,
  'dismissing through the latest message clears its badge without opening the chat');


-- Moderation only after a report
select tests.login('mod@acme.test');
select throws_ok($$select public.delete_message('00000000-0000-7000-8000-0000000a0402')$$,
  '42501', null, 'an organization moderator must use the moderation action');
select lives_ok($$select public.remove_reported_message('00000000-0000-7000-8000-0000000a0402')$$,
  'an organization moderator can remove a reported message');
select is((select status::text from public.message_reports where message_id = '00000000-0000-7000-8000-0000000a0402'),
  'actioned', 'removing reported content closes the report');
select throws_ok($$select public.remove_activity('00000000-0000-7000-8000-0000000a0501')$$, '42501', null,
  'org moderators cannot remove an unreported activity');

select tests.login('mem3@acme.test');
insert into public.reports (organization_id, subject_type, subject_id, reporter_id, reason)
values ('00000000-0000-7000-8000-00000000a001', 'activity', '00000000-0000-7000-8000-0000000a0501', tests.uid('mem3@acme.test'), 'Offensive title');

select tests.login('mod@acme.test');
select lives_ok($$select public.remove_activity('00000000-0000-7000-8000-0000000a0501', 'code of conduct')$$,
  'org moderators remove a reported activity');

-- Roles
select tests.login('mem1@acme.test');
select throws_ok(format('select public.set_member_role(%L, %L, %L)', '00000000-0000-7000-8000-00000000a001', tests.uid('mem2@acme.test'), 'admin'),
  '42501', null, 'members cannot change roles');

select tests.login('admin@acme.test');
select throws_ok(format('select public.set_member_role(%L, %L, %L)', '00000000-0000-7000-8000-00000000a001', tests.uid('mem2@acme.test'), 'owner'),
  '42501', null, 'admins cannot grant ownership');

select tests.login('owner@acme.test');
select throws_ok(format('select public.set_member_role(%L, %L, %L)', '00000000-0000-7000-8000-00000000a001', tests.uid('owner@acme.test'), 'member'),
  '42501', null, 'the last owner cannot step down');

select * from finish();
rollback;
