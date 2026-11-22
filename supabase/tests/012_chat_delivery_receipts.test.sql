begin;
\ir helpers/fixtures.psql

select plan(7);

select tests.login('mem1@acme.test');
insert into public.tribes (id, organization_id, name, slug, leader_id)
values ('00000000-0000-7000-8000-0000000a0301', '00000000-0000-7000-8000-00000000a001',
  'Lunch Club', 'lunch', tests.uid('mem1@acme.test'));

select id as conversation from public.conversations
where subject_id = '00000000-0000-7000-8000-0000000a0301' \gset

insert into public.messages (id, conversation_id, author_id, body, created_at)
values
  ('00000000-0000-7000-8000-0000000a0401', :'conversation', tests.uid('mem1@acme.test'), 'First', now() - interval '1 second'),
  ('00000000-0000-7000-8000-0000000a0402', :'conversation', tests.uid('mem1@acme.test'), 'Second', now());

select tests.login('mem2@acme.test');
select public.acknowledge_chat_delivery(array['00000000-0000-7000-8000-0000000a0402'::uuid]);
select public.join_tribe('00000000-0000-7000-8000-0000000a0301');
select is((select last_delivered_at from public.conversation_members
  where conversation_id = :'conversation' and user_id = tests.uid('mem2@acme.test')),
  null::timestamptz, 'a non-member cannot record delivery');

select public.acknowledge_chat_delivery(array['00000000-0000-7000-8000-0000000a0402'::uuid]);
select public.acknowledge_chat_delivery(array['00000000-0000-7000-8000-0000000a0401'::uuid]);
select is((select last_delivered_at from public.conversation_members
  where conversation_id = :'conversation' and user_id = tests.uid('mem2@acme.test')),
  now(), 'stale acknowledgements cannot move the delivery timestamp backwards');
select is((select last_read_at from public.conversation_members
  where conversation_id = :'conversation' and user_id = tests.uid('mem2@acme.test')),
  null::timestamptz, 'delivery does not mark the message as read');

select tests.login('mem1@acme.test');
select is((select last_delivered_at from public.conversation_members
  where conversation_id = :'conversation' and user_id = tests.uid('mem2@acme.test')),
  now(), 'the sender can read the recipient delivery timestamp');
select is((select last_delivered_at from public.conversation_members
  where conversation_id = :'conversation' and user_id = tests.uid('mem1@acme.test')),
  null::timestamptz, 'delivery only changes the caller membership');

select tests.login('mem2@acme.test');
select public.set_chat_view(:'conversation', gen_random_uuid(), true, '00000000-0000-7000-8000-0000000a0402');
select is((select last_read_at from public.conversation_members
  where conversation_id = :'conversation' and user_id = tests.uid('mem2@acme.test')),
  now(), 'opening the conversation marks the message as read');
select ok(not has_function_privilege('anon', 'public.acknowledge_chat_delivery(uuid[])', 'execute'),
  'anonymous users cannot call the delivery RPC');

select * from finish();
rollback;
