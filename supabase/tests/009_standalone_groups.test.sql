begin;
\ir helpers/fixtures.psql

select plan(14);
select tests.create_user('standalone@example.test');

select is_empty(
  $$select id from public.tribes where organization_id is null and status = 'active'$$,
  'a fresh database has no active predefined groups'
);
insert into public.tribes (name, slug) values ('Standalone test group', 'standalone-test-group');
insert into storage.objects (bucket_id, name)
values ('avatars', tests.uid('standalone@example.test')::text || '/standalone-avatar.png');

-- Test RLS independently of the API grants installed by the local stack.
grant select on public.tribes to anon;
select tests.login_anon();
select is_empty(
  $$select id from public.tribes where organization_id is null$$,
  'anonymous users cannot see standalone groups'
);

select tests.login('standalone@example.test');
select results_eq(
  $$select name from public.tribes where organization_id is null order by name$$,
  $$values ('Standalone test group'::text)$$,
  'a user without an organization can see a listed standalone group'
);
select id as darts from public.tribes where slug = 'standalone-test-group' and organization_id is null \gset
select is_empty($$select id from public.conversations$$, 'a nonmember cannot see the chat');
select is(public.join_tribe(:'darts')::text, 'active', 'a user without an organization can join');
select id as darts_chat from public.conversations where subject_id = :'darts' \gset

select tests.login('other@globex.test');
select is_empty(
  format('select user_id from public.tribe_members where tribe_id = %L', :'darts'),
  'a nonmember cannot see the standalone member list'
);
select is_empty(
  $$select name from storage.objects where bucket_id = 'avatars' and name like '%/standalone-avatar.png'$$,
  'a nonmember cannot read a standalone group member avatar'
);
select is(public.join_tribe(:'darts')::text, 'active', 'a user from an organization can also join');
select results_eq(
  $$select split_part(name, '/', 2) from storage.objects where bucket_id = 'avatars' and name like '%/standalone-avatar.png'$$,
  $$values ('standalone-avatar.png'::text)$$,
  'shared standalone group members can read each other’s avatars'
);
select lives_ok(
  format(
    'insert into public.messages (conversation_id, author_id, body) values (%L, auth.uid(), %L)',
    :'darts_chat', 'A message in the standalone test group'
  ),
  'joined members can write to the standalone chat'
);

select tests.login('standalone@example.test');
select is((select count(*) from public.messages where conversation_id = :'darts_chat'), 1::bigint, 'joined members can read chat');
select is((select count(*) from public.notifications where organization_id is null and type = 'chat_message'), 1::bigint,
  'standalone chats notify joined members');
select public.leave_tribe(:'darts');
select is_empty(
  format('select id from public.messages where conversation_id = %L', :'darts_chat'),
  'leaving revokes access to the chat'
);
select tests.login('other@globex.test');
select is_empty(
  $$select name from storage.objects where bucket_id = 'avatars' and name like '%/standalone-avatar.png'$$,
  'leaving revokes access to the former group member avatar'
);

select * from finish();
rollback;
