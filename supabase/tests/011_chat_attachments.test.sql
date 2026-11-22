begin;
\ir helpers/fixtures.psql

select plan(7);

select tests.login('mem1@acme.test');
insert into public.tribes (id, organization_id, name, slug, leader_id)
values ('00000000-0000-7000-8000-0000000a0301', '00000000-0000-7000-8000-00000000a001',
  'Lunch Club', 'lunch', tests.uid('mem1@acme.test'));

select id as conversation, concat_ws('/', tests.uid('mem1@acme.test'), id, '00000000-0000-7000-8000-0000000a0401') as object_key
from public.conversations where subject_id = '00000000-0000-7000-8000-0000000a0301' \gset

select lives_ok(format('insert into storage.objects (bucket_id, name) values (%L, %L)', 'chat-attachments', :'object_key'),
  'a member can stage an attachment in their own folder');

select tests.login('mem2@acme.test');
select throws_ok(format('insert into storage.objects (bucket_id, name) values (%L, %L)', 'chat-attachments',
    concat_ws('/', tests.uid('mem2@acme.test'), :'conversation', '00000000-0000-7000-8000-0000000a0402')),
  '42501', null, 'non-members cannot upload into a conversation');
select is(public.join_tribe('00000000-0000-7000-8000-0000000a0301')::text, 'active', 'join the conversation');
select is_empty($$select 1 from storage.objects where bucket_id = 'chat-attachments'$$,
  'other members cannot read an unpublished attachment');

select tests.login('mem1@acme.test');
insert into public.messages (id, conversation_id, author_id, body, attachment_name, attachment_type)
values ('00000000-0000-7000-8000-0000000a0401', :'conversation', tests.uid('mem1@acme.test'),
  'menu.pdf', 'menu.pdf', 'application/pdf');
select throws_ok($$update public.messages set attachment_name = 'something.pdf' where id = '00000000-0000-7000-8000-0000000a0401'$$,
  '42501', null, 'authors cannot change attachment identity after publication');

select tests.login('mem2@acme.test');
select isnt_empty($$select 1 from storage.objects where bucket_id = 'chat-attachments'$$,
  'members can download a published attachment');

select tests.login('mem1@acme.test');
select public.delete_message('00000000-0000-7000-8000-0000000a0401');
select is_empty($$select 1 from storage.objects where bucket_id = 'chat-attachments'$$,
  'attachments disappear after their message is deleted');

select * from finish();
rollback;
