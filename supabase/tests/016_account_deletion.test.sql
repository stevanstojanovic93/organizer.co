begin;
\ir helpers/fixtures.psql

select plan(13);

select tests.uid('owner@acme.test') as owner_id \gset
select tests.uid('mem1@acme.test') as member_id \gset
select tests.uid('mem2@acme.test') as successor_id \gset

insert into public.tribes (organization_id, leader_id, name, slug)
values
  ('00000000-0000-7000-8000-00000000a001', :'member_id', 'Shared test group', 'shared-deletion-test'),
  ('00000000-0000-7000-8000-00000000a001', :'member_id', 'Empty test group', 'empty-deletion-test');

insert into public.tribe_members (tribe_id, organization_id, user_id, role, status)
select id, organization_id, :'successor_id', 'member', 'active'
from public.tribes where slug = 'shared-deletion-test';

insert into public.activities (organization_id, host_id, type_id, title, starts_at, ends_at, details)
values ('00000000-0000-7000-8000-00000000a001', :'member_id', '00000000-0000-7000-8000-0000000c0001',
        'Deletion test activity', now() + interval '1 day', now() + interval '2 days', '{"format":"singles"}');

insert into public.messages (organization_id, conversation_id, author_id, body)
select c.organization_id, c.id, m.user_id, m.body
from public.conversations c join public.tribes t on c.subject_id = t.id
cross join (values (:'member_id'::uuid, 'Removed message'), (:'successor_id'::uuid, 'Retained message')) m(user_id, body)
where t.slug = 'shared-deletion-test';

select ok(not has_function_privilege('authenticated', 'public.account_deletion_objects(uuid)', 'EXECUTE'),
  'authenticated users cannot enumerate account files');
select throws_ok(format('select * from public.account_deletion_objects(%L)', :'owner_id'),
  'P0001', 'account_deletion_requires_owner', 'an organization with other members needs a successor owner before erasure');
select throws_ok(format('delete from auth.users where id = %L', :'owner_id'),
  'P0001', 'account_deletion_requires_owner', 'the Auth deletion also enforces owner continuity');

insert into storage.objects (bucket_id, name, owner_id)
values ('avatars', :'successor_id' || '/avatar.png', :'successor_id');

select results_eq(
  format('select name from public.account_deletion_objects(%L)', :'successor_id'),
  format('values (%L::text)', :'successor_id' || '/avatar.png'),
  'the service can find the requested account’s files');

insert into public.reports (organization_id, subject_type, subject_id, reporter_id, reason)
values ('00000000-0000-7000-8000-00000000a001', 'user', :'member_id', :'successor_id', 'Test report');
insert into public.audit_log (actor_id, action, subject_type, subject_id, after)
values (:'successor_id', 'member.role_changed', 'user', :'member_id', '{"role":"member"}');
insert into public.notifications (organization_id, user_id, type, payload)
values ('00000000-0000-7000-8000-00000000a001', :'successor_id', 'tribe_join_requested',
        jsonb_build_object('user_id', :'member_id'::uuid));

select lives_ok(format('delete from auth.users where id = %L', :'member_id'), 'Auth deletion completes');
select is_empty(format('select id from public.profiles where id = %L', :'member_id'), 'the profile cascades');
select is_empty(format('select id from public.activities where host_id = %L', :'member_id'), 'hosted activities are removed');
select is((select leader_id from public.tribes where slug = 'shared-deletion-test'), :'successor_id'::uuid,
  'an active member inherits group leadership');
select ok(exists (select 1 from public.tribes where slug = 'empty-deletion-test' and status = 'archived' and leader_id is null),
  'a group without a successor is archived and loses its old leader reference');
select results_eq(
  $$select body from public.messages where body in ('Removed message', 'Retained message')$$,
  $$values ('Retained message'::text)$$, 'shared group messages by other members are preserved');

select is_empty(format('select id from public.reports where subject_id = %L', :'member_id'),
  'reports identifying the deleted user are erased');
select is_empty(format('select id from public.notifications where payload ->> %L = %L', 'user_id', :'member_id'),
  'notification payloads identifying the deleted user are erased');
select ok(exists (select 1 from public.audit_log where actor_id = :'successor_id'
  and action = 'member.role_changed' and subject_id is null and after is null),
  'structured identity is removed while keeping the audit event');

select * from finish();
rollback;
