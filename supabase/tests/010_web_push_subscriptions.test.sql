begin;
\ir helpers/fixtures.psql

select plan(6);

select tests.login('mem1@acme.test');
select lives_ok(
  format(
    'insert into public.web_push_subscriptions (endpoint, user_id, p256dh, auth) values (%L, %L, %L, %L)',
    'https://fcm.googleapis.com/fcm/send/test', auth.uid(), repeat('a', 87), repeat('b', 22)
  ),
  'a member can register their browser'
);
select is((select count(*) from public.web_push_subscriptions), 1::bigint, 'a member can read their subscription');

select tests.login('mem2@acme.test');
select is_empty($$select endpoint from public.web_push_subscriptions$$, 'another member cannot read the subscription');
select throws_ok(
  format(
    'insert into public.web_push_subscriptions (endpoint, user_id, p256dh, auth) values (%L, %L, %L, %L)',
    'https://fcm.googleapis.com/fcm/send/other', tests.uid('mem1@acme.test'), repeat('a', 87), repeat('b', 22)
  ),
  '42501', null,
  'a member cannot subscribe on behalf of another user'
);
select is_empty(
  $$delete from public.web_push_subscriptions returning endpoint$$,
  'another member cannot delete the subscription'
);

select tests.login('mem1@acme.test');
select results_eq(
  $$delete from public.web_push_subscriptions returning endpoint$$,
  $$values ('https://fcm.googleapis.com/fcm/send/test'::text)$$,
  'the subscription owner can unsubscribe'
);

select * from finish();
rollback;
