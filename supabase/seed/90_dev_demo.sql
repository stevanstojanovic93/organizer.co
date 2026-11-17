-- Demo data for local and dev ONLY (scripts/seed.sh refuses to run this on stg/prod).
-- Expects the demo users to exist already (scripts/create-demo-users.mjs creates them).
-- Idempotent: demo tribes are upserted, demo activities are recreated on each run.

begin;

create temporary table demo_users on commit drop as
select u.id, u.email, d.role::public.org_role as role, d.office, d.department
from (values
  ('ana@demo.organizer.test',    'admin',     'PD',         'Engineering'),
  ('marko@demo.organizer.test',  'member',    'TSC',        'Support'),
  ('jelena@demo.organizer.test', 'moderator', 'TMC',        'Marketing'),
  ('nikola@demo.organizer.test', 'member',    'DataForce',  'Data'),
  ('milica@demo.organizer.test', 'member',    'Production', 'Production'),
  ('stefan@demo.organizer.test', 'member',    'OLE',        'Localization')
) as d (email, role, office, department)
join auth.users u on lower(u.email) = d.email;

do $$
begin
  if (select count(*) from demo_users) < 6 then
    raise exception 'Demo users missing. Run scripts/create-demo-users.mjs first.';
  end if;
end;
$$;

create temporary table demo_ctx on commit drop as
select o.id as org,
  (select id from demo_users where email like 'ana@%') as ana,
  (select id from demo_users where email like 'marko@%') as marko,
  (select id from demo_users where email like 'jelena@%') as jelena,
  (select id from demo_users where email like 'nikola@%') as nikola,
  (select id from demo_users where email like 'milica@%') as milica,
  (select id from demo_users where email like 'stefan@%') as stefan
from public.organizations o where o.slug = 'transperfect';

-- Memberships with offices
insert into public.organization_members (organization_id, user_id, role, status, department, office_id)
select c.org, du.id, du.role, 'active', du.department, ofc.id
from demo_users du
cross join demo_ctx c
left join public.offices ofc on ofc.organization_id = c.org and ofc.name = du.office
on conflict (organization_id, user_id) do update
  set role = excluded.role, status = 'active', department = excluded.department, office_id = excluded.office_id;

-- Tribes (the creator becomes leader via trigger)
insert into public.tribes (organization_id, name, slug, description, join_policy, leader_id)
select c.org, t.name, t.slug, t.description, t.policy::public.join_policy, t.leader
from demo_ctx c
cross join lateral (values
  ('Pikado Crew',         'pikado-crew',   'Darts after work and at lunch. All levels welcome.', 'open',     c.marko),
  ('Table Tennis League', 'table-tennis',  'Friendly matches and a monthly round robin.',         'open',     c.stefan),
  ('WoW Raiders',         'wow-raiders',   'Weekly raids on EU servers. Ask to join.',            'approval', c.nikola),
  ('Lunch Club',          'lunch-club',    'Trying a new place every week.',                      'open',     c.milica)
) as t (name, slug, description, policy, leader)
on conflict (organization_id, slug) do nothing;

-- Tribe members
insert into public.tribe_members (tribe_id, user_id, organization_id, role, status)
select tr.id, m.user_id, c.org, m.role::public.tribe_role, 'active'
from demo_ctx c
join public.tribes tr on tr.organization_id = c.org
join lateral (values
  ('pikado-crew',  c.ana,    'moderator'), ('pikado-crew',  c.stefan, 'member'), ('pikado-crew', c.jelena, 'member'),
  ('table-tennis', c.marko,  'member'),    ('table-tennis', c.ana,    'member'),
  ('wow-raiders',  c.stefan, 'member'),
  ('lunch-club',   c.ana,    'member'),    ('lunch-club',   c.jelena, 'member'), ('lunch-club',  c.marko,  'member')
) as m (slug, user_id, role) on m.slug = tr.slug
on conflict (tribe_id, user_id) do nothing;

-- A pending join request, so the leader has something to decide
insert into public.tribe_members (tribe_id, user_id, organization_id, role, status, message)
select tr.id, c.marko, c.org, 'member', 'requested', 'Played WotLK for years, would love to join!'
from demo_ctx c join public.tribes tr on tr.organization_id = c.org and tr.slug = 'wow-raiders'
on conflict (tribe_id, user_id) do nothing;

-- Activities (recreated on every run)
delete from public.activities a using demo_ctx c where a.organization_id = c.org and 'demo-seed' = any (a.tags);

create temporary table demo_activities on commit drop as
with types as (select key, id from public.activity_types where organization_id is null)
select * from (values
  ('pikado',       'pikado-crew',  'Pikado at 16:00',             'organization'::public.activity_visibility,
   now()::date + time '16:00', 2, 4,    'open'::public.join_policy,
   '{"kind": "office", "name": "Kitchen dart board"}'::jsonb,
   '{"gameMode": "501", "format": "doubles", "skillLevel": "casual", "boardLocation": "2nd floor kitchen"}'::jsonb, 'marko'),
  ('table_tennis', 'table-tennis', 'Lunch break table tennis',     'organization',
   now()::date + 1 + time '12:30', 2, 4, 'open',
   '{"kind": "office", "name": "Game room"}'::jsonb,
   '{"format": "doubles", "bestOf": 3}'::jsonb, 'stefan'),
  ('lunch_out',    'lunch-club',   'Friday lunch: new ramen place', 'organization',
   now()::date + 3 + time '13:00', 2, 8, 'open',
   '{"kind": "venue", "name": "Ramen bar", "address": "Knez Mihailova 1, Belgrade"}'::jsonb,
   '{"restaurant": "Ramen bar", "cuisine": "Japanese", "priceRange": "mid", "meetPoint": "Reception"}'::jsonb, 'milica'),
  ('food_order',   null,           'Burger order for the team',     'organization',
   now()::date + time '11:30', 2, null, 'open',
   '{"kind": "online", "name": "Delivery to the office"}'::jsonb,
   jsonb_build_object('restaurant', 'Burger House', 'orderDeadline', to_char((now()::date + time '11:00') at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
                      'deliveryOrPickup', 'delivery', 'costSplit', 'each_pays_own'), 'ana'),
  ('gaming',       'wow-raiders',  'Thursday raid night',           'tribe',
   now()::date + 2 + time '20:00', 5, 10, 'approval',
   '{"kind": "online", "name": "Discord"}'::jsonb,
   '{"game": "World of Warcraft", "platform": "pc", "mode": "raid", "server": "EU"}'::jsonb, 'nikola'),
  ('celebration',  null,           'Housewarming party',            'organization',
   now()::date + 9 + time '19:00', 5, 25, 'open',
   '{"kind": "venue", "name": "My new apartment (address for guests)"}'::jsonb,
   '{"occasion": "housewarming", "bringList": ["Snacks", "Drinks", "Good mood"]}'::jsonb, 'ana')
) as v (type_key, tribe_slug, title, visibility, starts_at, min_p, max_p, policy, location, details, host);

insert into public.activities (organization_id, tribe_id, type_id, host_id, title, visibility, schedule_kind,
                               starts_at, min_participants, max_participants, join_policy, location, details, tags)
select c.org, tr.id, at.id,
  case da.host when 'ana' then c.ana when 'marko' then c.marko when 'nikola' then c.nikola
               when 'milica' then c.milica when 'stefan' then c.stefan else c.jelena end,
  da.title, da.visibility, 'fixed', da.starts_at at time zone 'Europe/Belgrade', da.min_p, da.max_p, da.policy,
  da.location, da.details, array['demo-seed']
from demo_activities da
cross join demo_ctx c
join public.activity_types at on at.organization_id is null and at.key = da.type_key
left join public.tribes tr on tr.organization_id = c.org and tr.slug = da.tribe_slug;

-- Private details for the housewarming (visible to going guests only)
insert into public.activity_private_details (activity_id, details)
select a.id, '{"hostAddress": "Demo street 1, Belgrade"}'::jsonb
from public.activities a join demo_ctx c on a.organization_id = c.org
where 'demo-seed' = any (a.tags) and a.title = 'Housewarming party';

-- Participants
insert into public.participations (activity_id, user_id, organization_id, status)
select a.id, p.user_id, c.org, p.status::public.participation_status
from demo_ctx c
join public.activities a on a.organization_id = c.org and 'demo-seed' = any (a.tags)
join lateral (values
  ('Pikado at 16:00',              c.ana,    'going'), ('Pikado at 16:00', c.stefan, 'going'), ('Pikado at 16:00', c.jelena, 'going'),
  ('Lunch break table tennis',     c.marko,  'going'),
  ('Friday lunch: new ramen place', c.ana,   'going'), ('Friday lunch: new ramen place', c.jelena, 'going'),
  ('Burger order for the team',    c.marko,  'going'), ('Burger order for the team', c.nikola, 'going'),
  ('Thursday raid night',          c.stefan, 'going'),
  ('Housewarming party',           c.marko,  'going'), ('Housewarming party', c.jelena, 'going'),
  ('Housewarming party',           c.milica, 'going'), ('Housewarming party', c.stefan, 'going')
) as p (title, user_id, status) on p.title = a.title
on conflict (activity_id, user_id) do nothing;

do $$
begin
  perform private.refresh_activity_status(a.id)
  from public.activities a join demo_ctx c on a.organization_id = c.org
  where 'demo-seed' = any (a.tags);
end;
$$;

-- Food orders
insert into public.activity_orders (activity_id, user_id, item, price_cents, currency)
select a.id, o.user_id, o.item, o.price, 'RSD'
from demo_ctx c
join public.activities a on a.organization_id = c.org and a.title = 'Burger order for the team' and 'demo-seed' = any (a.tags)
cross join lateral (values (c.ana, 'Classic burger, no onions', 95000), (c.marko, 'Chicken burger + fries', 110000)) as o (user_id, item, price);

-- A little chat history
insert into public.messages (conversation_id, author_id, body)
select cv.id, m.author, m.body
from demo_ctx c
join public.activities a on a.organization_id = c.org and a.title = 'Pikado at 16:00' and 'demo-seed' = any (a.tags)
join public.conversations cv on cv.kind = 'activity' and cv.subject_id = a.id
cross join lateral (values (c.marko, 'Who brings the darts?'), (c.ana, 'I have a set in my drawer'), (c.stefan, 'I''ll be 5 min late')) as m (author, body);

insert into public.messages (conversation_id, author_id, body)
select cv.id, m.author, m.body
from demo_ctx c
join public.tribes tr on tr.organization_id = c.org and tr.slug = 'lunch-club'
join public.conversations cv on cv.kind = 'tribe' and cv.subject_id = tr.id
cross join lateral (values (c.milica, 'Welcome to Lunch Club! Post your favourite places here.')) as m (author, body)
where not exists (select 1 from public.messages x where x.conversation_id = cv.id);

commit;
