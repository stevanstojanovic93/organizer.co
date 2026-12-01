begin;
\ir helpers/fixtures.psql
select plan(12);
delete from private.platform_superowner;
insert into private.platform_superowner(user_id) values(tests.uid('admin@acme.test'));
select tests.login('owner@acme.test');
select throws_ok($$select public.create_slawka('owner@acme.test')$$,'42501',null,'only platform owner provisions studio');
select tests.login('admin@acme.test');
select public.create_slawka('owner@acme.test') as org \gset
select tests.login('owner@acme.test');
select public.studio_change(:'org','client','{"name":"Ana","phone":"123","note":"private"}') as client \gset
select public.studio_change(:'org','settings','{"discount":10,"capacity":1}');
select gen_random_uuid() as package \gset
select public.studio_change(:'org','payment',jsonb_build_object('id',:'package','client',:'client','credits',8,'paid',current_date,'expires',current_date+30));
select is(public.studio_snapshot(:'org')->'packages'->0->>'price','9900','promotion is applied on purchase');
select public.studio_change(:'org','price',jsonb_build_object('client',:'client','credits',1,'price',1500));
select public.studio_change(:'org','payment',jsonb_build_object('id',gen_random_uuid(),'client',:'client','credits',1,'paid',current_date,'expires',current_date+30));
select ok(public.studio_snapshot(:'org')->'packages' @> '[{"price":1500}]','override wins over promotion');
select jsonb_build_object('client',:'client','package',:'package','starts',jsonb_build_array((current_date+1)::text||' 10:00'),'minutes',60) as booking \gset
select public.studio_change(:'org','book',:'booking');
select is(jsonb_array_length(public.studio_snapshot(:'org')->'sessions'),1,'booking saved');
select throws_ok(format('select public.studio_change(%L,%L,%L)',:'org','book',:'booking'),'P0001','client overlap','overlap blocked');
select public.studio_snapshot(:'org')->'sessions'->0->>'id' as session \gset
select public.studio_change(:'org','held',jsonb_build_object('client',:'client','package',:'package','session',:'session'));
select is(public.studio_snapshot(:'org')->'sessions'->0->>'status','held','attendance recorded');
select public.studio_change(:'org','invite',jsonb_build_object('client',:'client','email','mem1@acme.test')) as token \gset
select tests.login('other@globex.test');
select is(public.studio_snapshot(:'org'),null::jsonb,'other tenant cannot read');
select throws_ok(format('select public.studio_change(%L,%L,%L)',:'org','book',:'booking'),'P0002',null,'other tenant cannot write');
select tests.login('mem1@acme.test');
select public.accept_invitation(:'token');
select is(public.studio_snapshot(:'org')->'clients'->0->>'id',:'client','invitation links original record');
select is(public.studio_snapshot(:'org')->'clients'->0->>'note',null::text,'private note hidden');
select is(jsonb_array_length(public.studio_snapshot(:'org')->'packages'),2,'member sees package history');
select throws_ok(format('select public.studio_change(%L,%L,%L)',:'org','book',:'booking'),'P0002',null,'member cannot write');
select * from finish();
rollback;
