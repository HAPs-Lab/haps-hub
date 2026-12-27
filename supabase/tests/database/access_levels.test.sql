-- Tests for 20261227190000_access_levels.sql: what every level sees in every app, and
-- that the sensitive columns of people cannot be read. Made-up data only.
-- Run by CI with `supabase test db`; everything is rolled back at the end.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into public.people (full_name, email, kind) values
  ('Lab Member', 'member@example.org', 'lab_member'), ('Student', 'student@example.org', 'student');
insert into auth.users (id, email, raw_user_meta_data, aud, role) values
  ('00000000-0000-4000-b000-000000000001', 'admin@example.org',   '{"full_name":"Test Admin"}',        'authenticated', 'authenticated'),
  ('00000000-0000-4000-b000-000000000002', 'member@example.org',  '{}',                                'authenticated', 'authenticated'),
  ('00000000-0000-4000-b000-000000000003', 'student@example.org', '{}',                                'authenticated', 'authenticated'),
  ('00000000-0000-4000-b000-000000000004', 'norole@example.org',  '{"full_name":"No Role"}',           'authenticated', 'authenticated'),
  ('00000000-0000-4000-b000-000000000005', 'calvw@example.org',   '{"full_name":"Calendar Visitor"}',  'authenticated', 'authenticated'),
  ('00000000-0000-4000-b000-000000000006', 'stdvw@example.org',   '{"full_name":"Standards Visitor"}', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-b000-000000000007', 'bankvw@example.org',  '{"full_name":"Bank Visitor"}',      'authenticated', 'authenticated'),
  ('00000000-0000-4000-b000-000000000008', 'peoed@example.org',   '{"full_name":"People Editor"}',     'authenticated', 'authenticated');
insert into public.hub_admin (person_id) select id from public.people where email = 'admin@example.org';
insert into public.app_roles (person_id, app, role)
  select p.id, r.app, r.role from public.people p
  join (values ('student@example.org', 'sample-bank', 'contributor'), ('calvw@example.org', 'calendar', 'viewer'),
               ('stdvw@example.org', 'standards', 'viewer'), ('bankvw@example.org', 'sample-bank', 'viewer'),
               ('peoed@example.org', 'people', 'editor')) as r (email, app, role) on r.email = p.email;

-- One record of everything.
insert into public.people (full_name, kind, phone, notes) values ('Contact', 'site_contact', '+1 555 0101', 'Private note');
insert into public.sites (project_id, region, number, name, country)
  select id, 'AF', 91, 'Example Hill', 'Ghana' from public.projects where code = 'GAPS';
insert into public.site_contacts (site_id, person_id)
  select s.id, p.id from public.sites s, public.people p where p.full_name = 'Contact';
insert into public.calendar_entries (project_id, year, quarter, last_quarter, sampler)
  select id, 2026, 1, 1, 'PUF' from public.projects where code = 'GAPS';
insert into public.calendar_notes (project_id, year, note) select id, 2026, 'x' from public.projects where code = 'GAPS';
insert into public.chemicals (name) values ('Example A');
insert into public.standards (code, name) values ('Q1', 'Example standard');
insert into public.samples (project_id, kind, site_id, year, quarter, sampler)
  select project_id, 'sample', id, 2026, 1, 'PUF' from public.sites;
insert into public.sample_events (sample_id, event, happened_on) select id, 'sent', '2026-01-05' from public.samples;

create function public.zz_as(n int) returns text language sql as
$$ select set_config('request.jwt.claims', format('{"sub":"00000000-0000-4000-b000-%s","role":"authenticated"}', lpad(n::text, 12, '0')), true) $$;
grant execute on function public.zz_as(int) to authenticated;
-- Which kinds of data the signed-in person can read, one letter each: people (P), sites (S),
-- contacts (C), calendar (K, N), chemicals and standards (H, T), samples, events and
-- their status (A, E, U), projects and lists (J, V).
create function public.zz_reads() returns text language sql as $$
  select concat(
    case when exists (select 1 from public.people where full_name = 'Contact') then 'P' end,
    case when exists (select 1 from public.sites) then 'S' end,
    case when exists (select 1 from public.site_contacts) then 'C' end,
    case when exists (select 1 from public.calendar_entries) then 'K' end,
    case when exists (select 1 from public.calendar_notes) then 'N' end,
    case when exists (select 1 from public.chemicals) then 'H' end,
    case when exists (select 1 from public.standards) then 'T' end,
    case when exists (select 1 from public.samples) then 'A' end,
    case when exists (select 1 from public.sample_events) then 'E' end,
    case when exists (select 1 from public.sample_status) then 'U' end,
    case when exists (select 1 from public.projects) then 'J' end,
    case when exists (select 1 from public.vocab) then 'V' end) $$;
grant execute on function public.zz_reads() to authenticated;
create function public.zz_role(a text) returns text language sql as
$$ select r ->> 'role' from jsonb_array_elements(public.my_access() -> 'roles') r where r ->> 'app' = a $$;
grant execute on function public.zz_role(text) to authenticated;

set local role authenticated;

-- ---------------------------------------------------------------------------
-- What each level reads.
-- ---------------------------------------------------------------------------
select public.zz_as(1);
select is(public.zz_reads(), 'PSCKNHTAEUJV', 'the admin reads everything');
select public.zz_as(2);
select is(public.zz_reads(), 'PSCKNHTAEUJV', 'a lab member without roles reads every app');
select is(public.zz_role('people'), 'viewer', '... as a viewer');
select is(public.zz_role('extraction'), 'viewer', '... also of apps still to come');
select ok(public.zz_role('hub') is null and public.zz_role('gaps-globe') is null, '... but the Hub and outside apps have no roles');
select ok((select count(*) from public.audit_log where app = 'standards') > 0, '... with their history');
select is((select count(*)::int from public.audit_log where table_name in ('people', 'app_roles', 'hub_admin')), 0, '... except the one of people');
select is((select string_agg(p.full_name, ', ' order by p.full_name) from public.people_details() d join public.people p using (id)), 'Contact, Lab Member',
  '... and details only of site contacts and themself');
select public.zz_as(3);
select is(public.zz_reads(), 'PSCKNHTAEUJV', 'a student too');
select is(public.zz_role('sample-bank'), 'contributor', '... and a role they were given counts');
select is(public.zz_role('sites'), 'viewer', '... next to the apps they just see');
select public.zz_as(4);
select is(public.zz_reads(), '', 'a visitor without roles reads nothing');
select is(public.my_access() -> 'roles', '[]'::jsonb, '... and has no roles');
select is((select count(*)::int from public.people), 1, '... besides their own record');
select public.zz_as(5);
select is(public.zz_reads(), 'PKNJV', 'a visitor with a Calendar role reads the calendar and names');
select public.zz_as(6);
select is(public.zz_reads(), 'PHTJV', 'a visitor with a Standards role reads standards and names');
select public.zz_as(7);
select is(public.zz_reads(), 'PSCAEUJV', 'a visitor with a Sample Bank role also reads sites and contacts');
select public.zz_as(8);
select is(public.zz_reads(), 'PJV', 'a visitor who edits People reads no other app');

-- ---------------------------------------------------------------------------
-- Seeing is not changing.
-- ---------------------------------------------------------------------------
select public.zz_as(3);
insert into public.samples (project_id, kind, site_id, year, quarter, sampler)
  select project_id, 'sample', id, 2026, 2, 'PUF' from public.sites;
select set_config('test.batch', (select string_agg(id::text, ',') from public.audit_log where review_status = 'needs_review'), true);
select public.zz_as(2);
select throws_ok($$insert into public.sites (project_id, region, number, name, country) select id, 'AF', 92, 'X', 'Ghana' from public.projects where code = 'GAPS'$$,
  '42501', null, 'a lab member without roles cannot add sites');
select throws_ok($$insert into public.people (full_name, kind) values ('X', 'site_contact')$$, '42501', null, '... or people');
select throws_ok($$insert into public.chemicals (name) values ('X')$$, '42501', null, '... or chemicals');
select throws_ok($$insert into public.sample_events (sample_id, event) select id, 'moved' from public.samples$$, '42501', null, '... or events');
update public.calendar_entries set status = 'cancelled';
select is((select status from public.calendar_entries), 'planned', '... or change the calendar');
select throws_ok($$insert into public.app_roles (person_id, app, role) select id, 'sites', 'editor' from public.people where full_name = 'Lab Member'$$,
  '42501', null, '... or give themself a role');
select throws_ok($$select public.approve_changes(string_to_array(current_setting('test.batch'), ',')::bigint[])$$, '42501', null, '... or approve');

-- ---------------------------------------------------------------------------
-- Sensitive columns, for everybody: only people_details() gives them.
-- ---------------------------------------------------------------------------
select public.zz_as(8);
select throws_ok('select * from public.people', '42501', null, 'the whole table cannot be read');
select throws_ok('select phone from public.people', '42501', null, '... nor phones');
select throws_ok('select email from public.people', '42501', null, '... nor emails');
select throws_ok('select notes from public.people', '42501', null, '... nor notes');
select throws_ok('select user_id from public.people', '42501', null, '... nor logins');
select throws_ok($$select id from public.people where phone like '+1%'$$, '42501', null, '... nor guessed with a filter');
select throws_ok($$update public.people set phone = '1' where full_name = 'Contact' returning phone$$, '42501', null, '... nor given back after a change');
select lives_ok($$update public.people set phone = '1', notes = 'y' where full_name = 'Contact' returning id, full_name$$, 'a People editor still changes them');

-- ---------------------------------------------------------------------------
-- The kind is what opens the apps, so leaving closes them.
-- ---------------------------------------------------------------------------
select public.zz_as(1);
update public.people set active = false where full_name = 'Lab Member';
update public.people set kind = 'visitor' where full_name = 'Student';
select public.zz_as(2);
select is(public.zz_reads(), '', 'a lab member who left reads nothing');
select public.zz_as(3);
select is(public.zz_reads(), 'PSCAEUJV', 'a student who becomes a visitor keeps only the apps they have a role in');

reset role;
set local role anon;
select throws_ok('select id, full_name from public.people', '42501', null, 'visitors to the site cannot read names');

select * from finish();
rollback;
