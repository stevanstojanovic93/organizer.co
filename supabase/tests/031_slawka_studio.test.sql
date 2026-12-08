begin;
\ir helpers/fixtures.psql
select plan(82);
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
select is(public.studio_snapshot(:'org')->>'reminder_minutes','30','default reminder is thirty minutes');
select public.save_studio_settings(:'org','{"discount":10,"capacity":1,"reminder_minutes":60}');
select is(public.studio_snapshot(:'org')->>'reminder_minutes','60','studio reminder saved');
select gen_random_uuid() as custom_package \gset
select jsonb_build_object('id',:'custom_package','client',:'client','credits',8,'paid',current_date,'expires',current_date+30,'price',8750,'opening_used',0) as custom_payment \gset
select public.studio_change(:'org','payment',:'custom_payment');
select ok(public.studio_snapshot(:'org')->'prices' @> '[{"credits":8,"price":8750}]','custom payment price remembered for this member');
select public.studio_change(:'org','edit_payment',:'custom_payment'::jsonb || '{"price":8500}');
select ok(public.studio_snapshot(:'org')->'packages' @> '[{"price":8500}]','existing payment can be corrected');
select public.studio_change(:'org','standalone_book',jsonb_build_object('client',:'client','minutes',60,'color','#2563EB','starts',jsonb_build_array((current_date-2)::text||' 09:00')));
select is(public.studio_snapshot(:'org')->'clients'->0->>'color','#2563EB','calendar color saved on member');
reset role;
select private.studio_reminders();
select tests.login('owner@acme.test');
select is(public.studio_snapshot(:'org')->'sessions'->0->>'status','held','expired booked training completed');
select public.studio_change(:'org','client','{"name":"Mila","phone":"456"}') as renewal_client \gset
select (now() at time zone 'Europe/Belgrade')::date as local_day \gset
select public.studio_change(:'org','payment',jsonb_build_object('id',gen_random_uuid(),'client',:'renewal_client','credits',8,'price',9250,'paid',:'local_day'::date-28,'expires',:'local_day'));
select public.studio_change(:'org','set_auto_renew',jsonb_build_object('client',:'renewal_client','enabled',false));
reset role;
select private.studio_reminders();
select is((select count(*) from private.studio_packages where client=:'renewal_client'),1::bigint,'stopped membership does not renew');
select tests.login('owner@acme.test');
select public.studio_change(:'org','set_auto_renew',jsonb_build_object('client',:'renewal_client','enabled',true));
reset role;
select is((select count(*) from private.studio_packages where client=:'renewal_client' and paid=:'local_day' and credits=8 and price=9250 and opening_used=0),1::bigint,'resuming an expired membership records the new payment');
update private.studio_packages set paid=:'local_day'::date-28,expires=:'local_day' where client=:'renewal_client' and paid=:'local_day';
select private.studio_reminders();
select private.studio_reminders();
select is((select count(*) from private.studio_packages where client=:'renewal_client' and expires=private.studio_default_renewal_on(:'local_day',8)+1 and price=9250 and credits=8),1::bigint,'cron records one renewal at the last price across retries');
insert into private.studio_sessions(org,trial_name,starts,minutes,status) values
  (:'org','Cancelled',now()-interval '4 hours',60,'cancelled'),
  (:'org','Moved',now()+interval '7 days',60,'booked'),
  (:'org','Reminder',now()+interval '45 minutes',15,'booked');
select private.studio_reminders();
select is((select status from private.studio_sessions where org=:'org' and trial_name='Cancelled'),'cancelled','expired cancellation preserved');
select is((select status from private.studio_sessions where org=:'org' and trial_name='Moved'),'booked','future session remains booked');
select ok(exists(select from public.notifications where organization_id=:'org' and type='studio_upcoming' and payload->>'client_name'='Reminder'),'custom reminder window applies to upcoming training');
select is(private.studio_default_renewal_on('2026-12-07',8),'2027-01-01'::date,'Monday purchase defaults to Friday of the fourth week');
select is(private.studio_default_renewal_on('2026-12-08',8),'2027-01-08'::date,'partial first week defaults to Friday of the fifth week');
select tests.login('owner@acme.test');
select gen_random_uuid() as date_package \gset
select public.studio_change(:'org','payment',jsonb_build_object('id',:'date_package','client',:'client','credits',8,'opening_used',7,'paid',:'local_day','expires',:'local_day'::date+29,'planned_renewal_on',:'local_day'::date+28));
select public.studio_change(:'org','renewal_reminder',jsonb_build_object('client',:'client','id',:'date_package','date',:'local_day'::date+27));
select public.studio_change(:'org','book',jsonb_build_object('client',:'client','package',:'date_package','minutes',60,'starts',jsonb_build_array((:'local_day'::date+10)::text||' 06:00')));
select (select item->>'id' from jsonb_array_elements(public.studio_snapshot(:'org')->'sessions') item where item->>'package'=:'date_package') as final_session \gset
select is((select item->>'renewal_on' from jsonb_array_elements(public.studio_snapshot(:'org')->'packages') item where item->>'id'=:'date_package'),(:'local_day'::date+10)::text,'final training becomes the payment renewal date');
select is((select item->>'reminder_on' from jsonb_array_elements(public.studio_snapshot(:'org')->'packages') item where item->>'id'=:'date_package'),(:'local_day'::date+10)::text,'final training updates the owner reminder');
select public.studio_change(:'org','move',jsonb_build_object('client',:'client','package',:'date_package','session',:'final_session','minutes',60,'starts',jsonb_build_array((:'local_day'::date+11)::text||' 06:00')));
select is((select item->>'reminder_on' from jsonb_array_elements(public.studio_snapshot(:'org')->'packages') item where item->>'id'=:'date_package'),(:'local_day'::date+11)::text,'moving final training updates the reminder');
select public.studio_change(:'org','cancelled',jsonb_build_object('client',:'client','package',:'date_package','session',:'final_session'));
select is((select item->>'renewal_on' from jsonb_array_elements(public.studio_snapshot(:'org')->'packages') item where item->>'id'=:'date_package'),(:'local_day'::date+28)::text,'cancelling final training restores the planned renewal');
reset role;
select (select id from private.studio_sessions where org=:'org' and trial_name='Reminder') as upcoming_session \gset
select tests.login('owner@acme.test');
select public.studio_change(:'org','session_note',jsonb_build_object('session',:'upcoming_session','note','Bring a mat'));
select is((select session->>'note' from jsonb_array_elements(public.studio_snapshot(:'org')->'sessions') session where session->>'id'=:'upcoming_session'),'Bring a mat','owner can add a note to an upcoming training');
select throws_ok(format('select public.studio_change(%L,%L,%L)',:'org','session_note',jsonb_build_object('session',:'upcoming_session','note','Overwrite')),'P0001','invalid session note','existing session note is preserved');
select throws_ok(format('select public.edit_studio_session_note(%L,%L,%L,%L)',:'org',:'session','Late note',''),'P0001','session note unavailable or changed','owner cannot edit a completed session note');
select public.edit_studio_session_note(:'org',:'upcoming_session','Updated note','Bring a mat');
select is((select session->>'note' from jsonb_array_elements(public.studio_snapshot(:'org')->'sessions') session where session->>'id'=:'upcoming_session'),'Updated note','owner can edit an existing note');
select throws_ok(format('select public.edit_studio_session_note(%L,%L,%L,%L)',:'org',:'upcoming_session','Stale change','Bring a mat'),'P0001','session note unavailable or changed','stale edits preserve the current note');
select public.edit_studio_session_note(:'org',:'upcoming_session','','Updated note');
select is((select session->>'note' from jsonb_array_elements(public.studio_snapshot(:'org')->'sessions') session where session->>'id'=:'upcoming_session'),'','owner can clear the note');
select public.studio_change(:'org','renewal_reminder',jsonb_build_object('client',:'client','id',:'custom_package','date',:'local_day'));
select ok(public.studio_snapshot(:'org')->'packages' @> jsonb_build_array(jsonb_build_object('id',:'custom_package','owner_reminder_on',:'local_day')),'owner reminder date is persisted');
reset role;
select private.studio_reminders();
select private.studio_reminders();
select is((select count(*) from public.notifications where organization_id=:'org' and user_id=tests.uid('owner@acme.test') and type='studio_renewal' and payload->>'client_name'='Ana'),1::bigint,'selected reminder is delivered to the owner once');
select public.studio_change(:'org','client','{"name":"Repeat client","phone":"123"}') as repeat_client \gset
select public.studio_change(:'org','payment',jsonb_build_object('id',gen_random_uuid(),'client',:'repeat_client','credits',1,'price',1750,'paid',:'local_day'::date-35,'expires',:'local_day'::date-30));
select public.studio_change(:'org','set_auto_renew',jsonb_build_object('client',:'repeat_client','enabled',true));
select ok(public.studio_snapshot(:'org')->'clients' @> jsonb_build_array(jsonb_build_object('id',:'repeat_client','auto_renew',false,'single_repetitions',1)),'single training cannot enable automatic renewal');
select public.save_studio_member_and_package(:'org',jsonb_build_object('client',:'repeat_client','name','Repeat client','phone','123','credits',1,'price',1750,'auto_renew',true,'single_repetitions',4));
select ok(public.studio_snapshot(:'org')->'clients' @> jsonb_build_array(jsonb_build_object('id',:'repeat_client','auto_renew',true,'single_repetitions',4)),'repetitions and renewal enabled atomically');
reset role;
select private.studio_reminders() from generate_series(1,6);
select is((select count(*) from private.studio_packages where client=:'repeat_client'),4::bigint,'single training series stops after four separate payments');
select is((select count(*) from private.studio_packages where client=:'repeat_client' and credits=1 and price=1750),4::bigint,'all four payments retain the single-training price');
select tests.login('owner@acme.test');
select public.save_studio_member_and_package(:'org',jsonb_build_object('client',:'client','name','Ana','phone','123','note','private','credits',8,'price',10000,'reminder_package',:'date_package','reminder_date',:'local_day'::date+2));
select ok(public.studio_snapshot(:'org')->'packages' @> jsonb_build_array(jsonb_build_object('id',:'date_package','reminder_on',:'local_day'::date+2)),'member profile save includes the package reminder');
select tests.login('other@globex.test');
select throws_ok(format('select public.studio_change(%L,%L,%L)',:'org','session_note',jsonb_build_object('session',:'upcoming_session','note','Foreign note')),'P0002',null,'other tenant cannot add a training note');
select is(public.studio_snapshot(:'org'),null::jsonb,'other tenant cannot read');
select throws_ok(format('select public.studio_change(%L,%L,%L)',:'org','book',:'booking'),'P0002',null,'other tenant cannot write');
select tests.login('mem1@acme.test');
select public.accept_invitation(:'token');
select is(public.studio_snapshot(:'org')->'clients'->0->>'id',:'client','invitation links original record');
select is(public.studio_snapshot(:'org')->'clients'->0->>'note',null::text,'private note hidden');
select is(jsonb_array_length(public.studio_snapshot(:'org')->'packages'),4,'member sees package history');
select throws_ok(format('select public.studio_change(%L,%L,%L)',:'org','book',:'booking'),'P0002',null,'member cannot write');
select throws_ok(format('select public.studio_change(%L,%L,%L)',:'org','edit_payment',:'custom_payment'),'P0002',null,'member cannot edit a payment');
select throws_ok(format('select public.studio_change(%L,%L,%L)',:'org','renewal_reminder',jsonb_build_object('client',:'client','id',:'custom_package','date',:'local_day')),'P0002',null,'member cannot change the owner reminder');
select throws_ok(format('select public.edit_studio_session_note(%L,%L,%L,%L)',:'org',:'upcoming_session','Unauthorized',''),'42501','studio owner required','member cannot edit the private note');
select throws_ok(format('select public.delete_studio_payment(%L,%L)',:'org',:'package'),'42501','studio owner required','member cannot delete a payment');
select tests.login('other@globex.test');
select throws_ok(format('select public.delete_studio_payment(%L,%L)',:'org',:'package'),'42501','studio owner required','another tenant cannot delete a payment');
select tests.login('owner@acme.test');
select public.studio_change(:'org','client','{"name":"Deleted payment client","phone":"123"}') as deleted_payment_client \gset
select gen_random_uuid() as deleted_payment \gset
select public.studio_change(:'org','payment',jsonb_build_object('id',:'deleted_payment','client',:'deleted_payment_client','credits',8,'paid',:'local_day','expires',:'local_day'::date+30));
select public.studio_change(:'org','book',jsonb_build_object('client',:'deleted_payment_client','package',:'deleted_payment','minutes',60,'starts',jsonb_build_array((:'local_day'::date+20)::text||' 06:00',(:'local_day'::date+21)::text||' 06:00')));
select (select item->>'id' from jsonb_array_elements(public.studio_snapshot(:'org')->'sessions') item where item->>'package'=:'deleted_payment' order by item->>'starts' limit 1) as held_payment_session \gset
select public.studio_change(:'org','held',jsonb_build_object('client',:'deleted_payment_client','package',:'deleted_payment','session',:'held_payment_session'));
select lives_ok(format('select public.delete_studio_payment(%L,%L)',:'org',:'deleted_payment'),'owner can delete a recorded payment');
select ok(not (public.studio_snapshot(:'org')->'packages' @> jsonb_build_array(jsonb_build_object('id',:'deleted_payment'))),'deleted payment disappears from the studio snapshot');
select ok(public.studio_snapshot(:'org')->'sessions' @> jsonb_build_array(jsonb_build_object('id',:'held_payment_session','client',:'deleted_payment_client','package',null,'status','held')),'completed session remains visible for the same member');
select ok(public.studio_snapshot(:'org')->'sessions' @> jsonb_build_array(jsonb_build_object('client',:'deleted_payment_client','package',null,'status','booked')),'upcoming session stays booked for the same member');

reset role;
insert into private.studio_clients(org,name,phone) values (:'org','Repeat eight','123') returning id as repeat_eight \gset
insert into private.studio_clients(org,name,phone,auto_renew) values (:'org','Repeat twelve','123',false) returning id as repeat_twelve \gset
insert into private.studio_clients(org,name,phone,auto_renew) values (:'org','Decline repeat','123',false) returning id as decline_client \gset
select gen_random_uuid() as source_eight, gen_random_uuid() as source_twelve, gen_random_uuid() as next_eight, gen_random_uuid() as decline_package \gset
insert into private.studio_packages(id,client,credits,opening_used,price,paid,expires) values
  (:'source_eight',:'repeat_eight',8,0,11000,:'local_day'::date-27,:'local_day'::date+1),
  (:'source_twelve',:'repeat_twelve',12,0,13000,:'local_day'::date-27,:'local_day'::date+1),
  (:'next_eight',:'repeat_eight',8,0,9900,:'local_day',:'local_day'::date+35),
  (:'decline_package',:'decline_client',8,7,11000,:'local_day'::date-27,:'local_day'::date+1);
insert into private.studio_sessions(package,starts,minutes,status)
values (:'decline_package',now()-interval '2 days',60,'held');
insert into private.studio_sessions(package,starts,minutes,status)
select :'source_eight', ((:'local_day'::date-27+(i/2)*7+(i%2)*2)+time '07:15') at time zone 'Europe/Belgrade',
  60, case when i=7 then 'booked' else 'held' end
from generate_series(0,7) i;
insert into private.studio_sessions(package,starts,minutes,status)
select :'source_twelve', ((:'local_day'::date-27+(i/3)*7+(i%3))+time '12:30') at time zone 'Europe/Belgrade',
  45, 'held'
from generate_series(0,11) i;
select tests.login('owner@acme.test');
select is((select count(*) from public.list_studio_repeat_offers(:'org') where package_id=:'source_eight'),0::bigint,'offer waits for automatic completion of the last session');
reset role;
select private.studio_reminders();
select private.studio_reminders();
select is((select count(*) from public.notifications where organization_id=:'org' and type='studio_repeat_schedule' and payload->>'repeat_package'=:'source_eight'),1::bigint,'repeat offer sends one notification across reminder retries');
select is((select user_id from public.notifications where organization_id=:'org' and type='studio_repeat_schedule' and payload->>'repeat_package'=:'source_eight'),tests.uid('owner@acme.test'),'only the studio owner gets the repeat notification');
select tests.login('mem1@acme.test');
select is((select count(*) from public.list_studio_repeat_offers(:'org')),0::bigint,'member cannot see repeat offers');
select throws_ok(format('select public.answer_studio_repeat_offer(%L,%L,true)',:'org',:'source_eight'),'42501','studio owner required','member cannot answer an offer');
select tests.login('other@globex.test');
select throws_ok(format('select public.answer_studio_repeat_offer(%L,%L,true)',:'org',:'source_eight'),'42501','studio owner required','another tenant cannot answer an offer');
select tests.login('owner@acme.test');
select is((select count(*) from public.list_studio_repeat_offers(:'org') where package_id in (:'source_eight',:'source_twelve')),2::bigint,'both package sizes become eligible');
reset role;
insert into private.studio_sessions(org,trial_name,starts,minutes,status)
values (:'org','Repeat conflict',((:'local_day'::date+3)+time '07:15') at time zone 'Europe/Belgrade',60,'booked')
returning id as repeat_blocker \gset
select tests.login('owner@acme.test');
select throws_ok(format('select public.answer_studio_repeat_offer(%L,%L,true)',:'org',:'source_eight'),'P0001','studio full','occupied slot rejects the series');
reset role;
select is((select count(*) from private.studio_sessions where package=:'next_eight'),0::bigint,'later conflict rolls back an earlier inserted slot');
delete from private.studio_sessions where id=:'repeat_blocker';
select tests.login('owner@acme.test');
select ok(public.answer_studio_repeat_offer(:'org',:'source_eight',true),'owner can confirm a repeat schedule');
select is(public.answer_studio_repeat_offer(:'org',:'source_eight',true),false,'retry cannot duplicate sessions');
select ok(public.answer_studio_repeat_offer(:'org',:'source_twelve',true),'owner can also confirm a twelve-session schedule without a recorded payment');
reset role;
select results_eq(
  format('select (starts at time zone %L),minutes from private.studio_sessions where package=%L order by starts','Europe/Belgrade',:'next_eight'),
  format('select (%L::date+1+(i/2)*7+(i%%2)*2)+time %L,60 from generate_series(0,7) i',:'local_day','07:15'),
  'eight sessions use the next payment with the same local weekdays, times and duration');
select is((select count(*) from private.studio_sessions where client=:'repeat_twelve' and package is null and status='booked'),12::bigint,'twelve sessions are booked without a payment when none exists');
select tests.login('owner@acme.test');
select ok(public.answer_studio_repeat_offer(:'org',:'decline_package',false),'owner can decline a repeat schedule');
select is(public.answer_studio_repeat_offer(:'org',:'decline_package',true),false,'declined offer cannot be replayed');

reset role;
insert into private.studio_clients(org,name,phone,auto_renew) values
  (:'org','Weekly single','123',false) returning id as weekly_single \gset
select gen_random_uuid() as old_single, gen_random_uuid() as held_single \gset
insert into private.studio_packages(id,client,credits,price,paid,expires)
values (:'old_single',:'weekly_single',1,2230,:'local_day'::date-5,:'local_day'::date-4);
insert into private.studio_sessions(id,package,starts,minutes,status)
values (:'held_single',:'old_single',((:'local_day'::date-5)+time '18:00') at time zone 'Europe/Belgrade',30,'held');
select tests.login('owner@acme.test');
select is((select credits from public.list_studio_repeat_offers(:'org') where package_id=:'old_single'),1,'paid single session can be repeated');
select ok(public.answer_studio_repeat_offer(:'org',:'old_single',true,true),'repeat paid single with automatic recording enabled');
reset role;
select is((select p.price from private.studio_packages p where p.client=:'weekly_single' and p.id<>:'old_single'),2230,'repeat reuses last single-session price');
select is((select p.paid from private.studio_packages p where p.client=:'weekly_single' and p.id<>:'old_single'),:'local_day'::date+2,'payment is dated on the first new session');
select is((select starts at time zone 'Europe/Belgrade' from private.studio_sessions s join private.studio_packages p on p.id=s.package where p.client=:'weekly_single' and p.id<>:'old_single'),(:'local_day'::date+2)+time '18:00','single session repeats one week later at the same local time');

insert into private.studio_clients(org,name,phone,auto_renew) values
  (:'org','Weekly unpaid','123',false) returning id as weekly_unpaid \gset
insert into private.studio_sessions(org,client,starts,minutes,status)
values (:'org',:'weekly_unpaid',((:'local_day'::date-4)+time '19:00') at time zone 'Europe/Belgrade',45,'held') returning id as unpaid_held \gset
select tests.login('owner@acme.test');
select ok(public.answer_studio_repeat_offer(:'org',:'unpaid_held',true,false),'standalone single can be repeated without recording a payment');
reset role;
select id as unpaid_booked from private.studio_sessions where client=:'weekly_unpaid' and status='booked' \gset
select tests.login('mem1@acme.test');
select throws_ok(format('select public.mark_studio_sessions_paid(%L,%L,array[%L]::uuid[],1)',:'org',:'weekly_unpaid',:'unpaid_booked'),'42501','studio owner required','member cannot mark a training paid');
select tests.login('owner@acme.test');
select throws_ok(format('select public.mark_studio_sessions_paid(%L,%L,array[%L]::uuid[],1)',:'org',:'weekly_single',:'unpaid_booked'),'P0001','invalid session selection','another client’s training is rejected');
select public.mark_studio_sessions_paid(:'org',:'weekly_unpaid',array[:'unpaid_booked']::uuid[],1) as late_payment \gset
select throws_ok(format('select public.mark_studio_sessions_paid(%L,%L,array[%L]::uuid[],1)',:'org',:'weekly_unpaid',:'unpaid_booked'),'P0001','invalid session selection','marking the same training twice cannot record another payment');
reset role;
select ok(exists(select from private.studio_sessions where id=:'unpaid_booked' and package=:'late_payment' and status='booked'),'mark paid preserves booked status and links the existing session');
select ok(exists(select from private.studio_packages where id=:'late_payment' and paid=:'local_day'::date+3 and credits=1),'mark paid records a payment dated on the first selected session');
select gen_random_uuid() as existing_twelve \gset
insert into private.studio_packages(id,client,credits,price,paid,expires)
values (:'existing_twelve',:'repeat_twelve',12,13000,:'local_day',:'local_day'::date+33);
select array_agg(id) as twelve_to_pay from private.studio_sessions where client=:'repeat_twelve' and package is null and status='booked' \gset
select tests.login('owner@acme.test');
select is(public.mark_studio_sessions_paid(:'org',:'repeat_twelve',:'twelve_to_pay'::uuid[],12),:'existing_twelve'::uuid,'bulk mark paid uses an existing payment with sufficient credits');
reset role;
select is((select count(*) from private.studio_sessions where package=:'existing_twelve' and status='booked'),12::bigint,'all selected sessions move to the payment without changing attendance status');
select * from finish();
rollback;
