-- Chat access and moderation: only members write, authors edit, moderators act only on
-- reported content, roles are protected.
begin;
\ir helpers/fixtures.psql

select plan(15);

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
select lives_ok($$select public.delete_message('00000000-0000-7000-8000-0000000a0402')$$, 'the tribe leader deletes a message in their tribe');

-- Moderation only after a report
select tests.login('mod@acme.test');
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
