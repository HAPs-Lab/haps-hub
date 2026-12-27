-- Table privileges for the API roles. Row-level security decides which rows;
-- these grants decide which commands reach the table at all. New Supabase
-- projects grant nothing by default, so every table must be granted explicitly.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

-- Signed-in people can use each table as intended.
select ok(has_table_privilege('authenticated', 'public.people',    'select, insert, update, delete'), 'people: full access (RLS limits it)');
select ok(has_table_privilege('authenticated', 'public.apps',      'select, insert, update, delete'), 'apps: full access (RLS limits it)');
select ok(has_table_privilege('authenticated', 'public.app_roles', 'select, insert, update, delete'), 'app_roles: full access (RLS limits it)');
select ok(has_table_privilege('authenticated', 'public.projects',  'select, insert, update, delete'), 'projects: full access (RLS limits it)');
select ok(has_table_privilege('authenticated', 'public.vocab',     'select, insert, update, delete'), 'vocab: full access (RLS limits it)');
select ok(has_table_privilege('authenticated', 'public.sites',     'select, insert, update, delete'), 'sites: full access (RLS limits it)');
select ok(has_table_privilege('authenticated', 'public.site_contacts', 'select, insert, update, delete'), 'site_contacts: full access (RLS limits it)');
select ok(has_table_privilege('authenticated', 'public.calendar_entries', 'select, insert, update, delete'), 'calendar_entries: full access (RLS limits it)');
select ok(has_table_privilege('authenticated', 'public.calendar_notes', 'select, insert, update, delete'), 'calendar_notes: full access (RLS limits it)');
select ok(has_table_privilege('authenticated', 'public.chemicals', 'select, insert, update, delete'), 'chemicals: full access (RLS limits it)');
select ok(has_table_privilege('authenticated', 'public.standards', 'select, insert, update, delete'), 'standards: full access (RLS limits it)');
select ok(has_table_privilege('authenticated', 'public.calibration_curves', 'select, insert, update, delete'), 'calibration_curves: full access (RLS limits it)');
select ok(has_table_privilege('authenticated', 'public.samples', 'select, insert, update, delete'), 'samples: full access (RLS limits it)');
select ok(has_table_privilege('authenticated', 'public.sample_events', 'select, insert, update, delete'), 'sample_events: full access (RLS limits it)');
select ok(has_table_privilege('authenticated', 'public.sample_status', 'select'), 'sample_status: readable (RLS of its tables limits it)');
select ok(not has_table_privilege('authenticated', 'public.sample_status', 'insert, update, delete'), 'sample_status: never written');
select ok(has_table_privilege('authenticated', 'public.procedures', 'select, insert, update, delete'), 'procedures: full access (RLS limits it)');
select ok(has_table_privilege('authenticated', 'public.extraction_batches', 'select, update'), 'extraction_batches: read and change');
select ok(not has_table_privilege('authenticated', 'public.extraction_batches', 'insert, delete'), 'extraction_batches: added and deleted only with their functions');
select ok(has_table_privilege('authenticated', 'public.batch_items', 'select'), 'batch_items: readable');
select ok(not has_table_privilege('authenticated', 'public.batch_items', 'insert, update, delete'), 'batch_items: changed only with their functions');
select ok(has_table_privilege('authenticated', 'public.batch_entries', 'select, insert, update'), 'batch_entries: read and fill in');
select ok(not has_table_privilege('authenticated', 'public.batch_entries', 'delete'), 'batch_entries: never deleted');
select ok(has_table_privilege('authenticated', 'public.batch_samples', 'select') and has_table_privilege('authenticated', 'public.last_vials', 'select'), 'views of the Extraction Tracker: readable');
select ok(has_table_privilege('authenticated', 'public.hub_admin', 'select, update'), 'hub_admin: read and hand over');
select ok(not has_table_privilege('authenticated', 'public.hub_admin', 'insert'), 'hub_admin: no second admin row');
select ok(not has_table_privilege('authenticated', 'public.hub_admin', 'delete'), 'hub_admin: cannot be removed');
select ok(has_table_privilege('authenticated', 'public.audit_log', 'select'), 'audit_log: readable (RLS limits it)');
select ok(not has_table_privilege('authenticated', 'public.audit_log', 'insert, update, delete, truncate'), 'audit_log: never writable');

-- Anonymous visitors: nothing on any table.
select is(
  (select count(*)::int from information_schema.role_table_grants
    where grantee = 'anon' and table_schema = 'public'),
  0, 'anon has no privilege on any public table');

-- A table created by a later migration gets nothing until it is granted.
create table public.zz_grant_probe (id int);
select ok(not has_table_privilege('authenticated', 'public.zz_grant_probe', 'select'), 'new tables are not readable by default');
select ok(not has_table_privilege('anon', 'public.zz_grant_probe', 'select'), 'new tables are not readable by anon');
-- Functions: anonymous visitors may call keep_alive() and nothing else.
-- (Every new function must revoke execute from public and anon explicitly.)
select is(
  (select coalesce(array_agg(p.proname::text order by p.proname), '{}')
     from pg_proc p
     join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')
      and has_function_privilege('anon', p.oid, 'execute')),
  array['keep_alive'],
  'anon can call only keep_alive()');

select * from finish();
rollback;
