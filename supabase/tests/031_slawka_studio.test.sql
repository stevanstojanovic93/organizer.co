begin;
\ir helpers/fixtures.psql
select plan(42);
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
select * from finish();
rollback;
