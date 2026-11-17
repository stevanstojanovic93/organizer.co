-- A member of one organization can never see or change anything in another.
begin;
\ir helpers/fixtures.psql

select plan(9);

-- Globex data, created by its member
select tests.login('other@globex.test');
insert into public.tribes (id, organization_id, name, slug, leader_id)
values ('00000000-0000-7000-8000-0000000b0101', '00000000-0000-7000-8000-00000000b001', 'Globex Darts', 'globex-darts', tests.uid('other@globex.test'));
insert into public.activities (id, organization_id, type_id, host_id, title, starts_at, details)
values ('00000000-0000-7000-8000-0000000b0201', '00000000-0000-7000-8000-00000000b001', '00000000-0000-7000-8000-0000000c0001',
        tests.uid('other@globex.test'), 'Globex game', now() + interval '1 day', '{"format": "singles"}');
insert into public.messages (conversation_id, author_id, body)
select id, tests.uid('other@globex.test'), 'secret' from public.conversations where subject_id = '00000000-0000-7000-8000-0000000b0201';
reset role;

-- An Acme member looks around
select tests.login('mem1@acme.test');

select results_eq('select slug from public.organizations', $$values ('acme'::text)$$, 'sees only their own organization');
select is_empty($$select 1 from public.tribes where organization_id = '00000000-0000-7000-8000-00000000b001'$$, 'cannot see other tribes');
select is_empty($$select 1 from public.activities where organization_id = '00000000-0000-7000-8000-00000000b001'$$, 'cannot see other activities');
select is_empty($$select 1 from public.messages where body = 'secret'$$, 'cannot read other messages');
select is_empty($$select 1 from public.profiles where id = tests.uid('other@globex.test')$$, 'cannot see other profiles');

select throws_ok(
  $$insert into public.activities (organization_id, type_id, host_id, title, starts_at, details)
    values ('00000000-0000-7000-8000-00000000b001', '00000000-0000-7000-8000-0000000c0001', tests.uid('mem1@acme.test'), 'Sneaky', now(), '{"format": "singles"}')$$,
  '42501', null, 'cannot post an activity into another organization');

select throws_ok(
  $$select public.join_activity('00000000-0000-7000-8000-0000000b0201')$$,
  '42501', null, 'cannot join another organization''s activity');

select throws_ok(
  $$select public.join_tribe('00000000-0000-7000-8000-0000000b0101')$$,
  '42501', null, 'cannot join another organization''s tribe');

-- Cross-tenant guard: an Acme activity cannot be attached to a Globex tribe
select throws_ok(
  $$insert into public.activities (organization_id, tribe_id, type_id, host_id, title, starts_at, details)
    values ('00000000-0000-7000-8000-00000000a001', '00000000-0000-7000-8000-0000000b0101', '00000000-0000-7000-8000-0000000c0001',
            tests.uid('mem1@acme.test'), 'Mixed', now(), '{"format": "singles"}')$$,
  '42501', null, 'activity cannot reference a tribe in another organization');

select * from finish();
rollback;
