-- Every table in public must have RLS enabled and at least one policy, and anonymous
-- users must not be able to read anything.
begin;
\ir helpers/fixtures.psql

select plan(4);

select is(
  (select array_agg(tablename::text order by tablename) from pg_tables where schemaname = 'public' and not rowsecurity),
  null,
  'RLS is enabled on every public table'
);

select is(
  (select array_agg(t.tablename::text order by t.tablename)
   from pg_tables t
   where t.schemaname = 'public'
     and not exists (select 1 from pg_policies p where p.schemaname = 'public' and p.tablename = t.tablename)),
  null,
  'every public table has at least one policy'
);

select is(
  (select array_agg(p.proname::text order by p.proname)
   from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname in ('public', 'private') and p.prosecdef
     and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')),
  null,
  'every SECURITY DEFINER function pins its search_path'
);

select tests.login_anon();
select throws_ok('select count(*) from public.organizations', '42501', null, 'anon cannot read organizations');

select * from finish();
rollback;
