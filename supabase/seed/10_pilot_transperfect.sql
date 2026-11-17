-- Pilot organization: TransPerfect, with its offices.
-- Runs in every environment (local, dev, stg, prod). Idempotent.
--
-- The email domain is added as verified so colleagues signing up with a
-- @transperfect.com address join automatically. Change or remove it here if the
-- pilot should be invite-only.

begin;

insert into public.organizations (name, slug, settings)
values ('TransPerfect', 'transperfect', '{"require_member_approval": false, "default_locale": "en"}'::jsonb)
on conflict (slug) do update set name = excluded.name;

insert into public.organization_domains (organization_id, domain, verified_at, auto_join)
select o.id, 'transperfect.com', now(), true
from public.organizations o where o.slug = 'transperfect'
on conflict (domain) do nothing;

insert into public.offices (organization_id, name, time_zone)
select o.id, office.name, 'Europe/Belgrade'
from public.organizations o
cross join (values ('PD'), ('TSC'), ('TMC'), ('TMGRC'), ('OLE'), ('Production'), ('DataForce')) as office (name)
where o.slug = 'transperfect'
on conflict (organization_id, name) do nothing;

commit;
