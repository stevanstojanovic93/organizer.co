begin;
\ir helpers/fixtures.psql
select plan(7);
update auth.users set email_confirmed_at = now() where email = 'other@globex.test';
select tests.login('owner@acme.test');
select public.create_invitation('00000000-0000-7000-8000-00000000a001', 'other@globex.test') as existing_token,
       public.create_invitation('00000000-0000-7000-8000-00000000a001', 'new@acme.test') as new_token \gset
select ok(not has_function_privilege(current_user, 'public.notify_existing_invitee(text)', 'execute'), 'lookup restricted to dispatcher');
reset role;
set local role service_role;
select ok(public.notify_existing_invitee(:'existing_token'), 'existing account notified');
select ok(public.notify_existing_invitee(:'existing_token'), 'retry succeeds');
select ok(not public.notify_existing_invitee(:'new_token'), 'new recipient uses email');
reset role;
select tests.login('other@globex.test');
select is((select count(*) from public.notifications where type = 'organization_invitation' and payload->>'invite_token' = :'existing_token'), 1::bigint, 'recipient sees one invitation');
select is((select count(*) from public.my_memberships()), 1::bigint, 'original membership before accepting');
select public.accept_invitation(:'existing_token');
select is((select count(*) from public.my_memberships() where status = 'active'), 2::bigint, 'both organizations available after accepting');
select * from finish();
rollback;
