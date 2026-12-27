-- Tests for 20261223200000_sites_app.sql: codes built by the database, list and time
-- zone checks, who may do what, approval of sites and contacts. Made-up data only.
-- Run by CI with `supabase test db`; everything is rolled back at the end.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, raw_user_meta_data, aud, role) values
  ('00000000-0000-4000-b000-000000000001', 'admin@example.org',  '{"full_name":"Test Admin"}',        'authenticated', 'authenticated'),
  ('00000000-0000-4000-b000-000000000002', 'contr@example.org',  '{"full_name":"Sites Contributor"}', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-b000-000000000003', 'viewer@example.org', '{"full_name":"Sites Viewer"}',      'authenticated', 'authenticated'),
  ('00000000-0000-4000-b000-000000000004', 'editor@example.org', '{"full_name":"Sites Editor"}',      'authenticated', 'authenticated'),
  ('00000000-0000-4000-b000-000000000005', 'other@example.org',  '{"full_name":"Bank Editor"}',       'authenticated', 'authenticated'),
  ('00000000-0000-4000-b000-000000000006', 'norole@example.org', '{"full_name":"No Role"}',           'authenticated', 'authenticated');
insert into public.hub_admin (person_id) select id from public.people where email = 'admin@example.org';
insert into public.app_roles (person_id, app, role)
  select p.id, r.app, r.role from public.people p
  join (values ('contr@example.org', 'sites', 'contributor'), ('viewer@example.org', 'sites', 'viewer'),
               ('editor@example.org', 'sites', 'editor'),     ('other@example.org', 'sample-bank', 'editor')) as r (email, app, role)
    on r.email = p.email;
insert into public.people (full_name, kind) values ('Old Contact', 'site_contact');

create function public.zz_as(n int) returns text language sql as
$$ select set_config('request.jwt.claims', format('{"sub":"00000000-0000-4000-b000-%s","role":"authenticated"}', lpad(n::text, 12, '0')), true) $$;
grant execute on function public.zz_as(int) to authenticated;
create function public.zz_project(c text) returns uuid language sql as $$ select id from public.projects where code = c $$;
grant execute on function public.zz_project(text) to authenticated;
create function public.zz_pending(t text) returns bigint[] language sql as
$$ select array_agg(id order by id) from public.audit_log where review_status = 'needs_review' and table_name = t $$;
grant execute on function public.zz_pending(text) to authenticated;

set local role authenticated;

-- ---------------------------------------------------------------------------
-- An editor adds sites: codes, lists, checks.
-- ---------------------------------------------------------------------------
select public.zz_as(4);
select lives_ok(
  $$insert into public.sites (project_id, region, number, name, country, iso2, iso3, latitude, longitude, altitude_m, site_type, time_zone)
    values (public.zz_project('GAPS'), 'AF', 91, 'Example Hill', 'Ghana', 'GH', 'GHA', 6.5, -1.4, 230, 'BG', 'Africa/Accra')$$,
  'an editor adds a site');
select is((select site_code from public.sites where name = 'Example Hill'), 'GAPS_AF91', 'the database builds the site code');
select is((select short_code from public.sites where name = 'Example Hill'), 'AF91', '... and the short code');
select is((select status from public.sites where name = 'Example Hill'), 'active', 'new sites are active');
select ok(not (select needs_review from public.sites where name = 'Example Hill'), 'an editor''s site is not pending');

insert into public.sites (project_id, region, number, name, country) values
  (public.zz_project('GAPS-MC'), 'WE', 7, 'Example City', 'Canada'), (public.zz_project('GAPS-MC'), 'WE', 123, 'Far Number', 'Canada');
select is((select site_code from public.sites where name = 'Example City'), 'GAPS-MC_WE07', 'numbers have at least two digits');
select is((select site_code from public.sites where name = 'Far Number'), 'GAPS-MC_WE123', '... and are never cut');
update public.sites set number = 8, site_code = 'FORGED' where name = 'Example City';
select is((select site_code from public.sites where name = 'Example City'), 'GAPS-MC_WE08', 'the code follows the number, whatever is sent');

select throws_ok($$insert into public.sites (project_id, region, number, name, country) values (public.zz_project('GAPS'), 'AF', 91, 'Twice', 'Ghana')$$,
  '23505', null, 'two sites cannot share a code');
select throws_ok($$insert into public.sites (project_id, region, number, name, country) values (public.zz_project('GAPS'), 'ZZ', 1, 'X', 'Ghana')$$,
  '23514', null, 'the region must be in the list');
select throws_ok($$update public.sites set site_type = 'ZZ' where name = 'Example Hill'$$, '23514', null, 'the type must be in the list');
select throws_ok($$update public.sites set status = 'closed' where name = 'Example Hill'$$, '23514', null, 'the status must be in the list');
select throws_ok($$update public.sites set latitude = 91 where name = 'Example Hill'$$, '23514', null, 'latitude has limits');
select throws_ok($$update public.sites set longitude = null where name = 'Example Hill'$$, '23514', null, 'no longitude without latitude');
select throws_ok($$update public.sites set time_zone = 'Mars/Base' where name = 'Example Hill'$$, '22023', null, 'the time zone must exist');
select throws_ok($$update public.sites set time_zone = 'EST5EDT4' where name = 'Example Hill'$$, '22023', null, '... and be a place name');
select throws_ok($$insert into public.sites (project_id, name, country) values (public.zz_project('GAPS'), 'X', 'Ghana')$$, '23502', null, 'a site needs a code');

-- Projects with their own codes.
insert into public.projects (code, name) values ('DEMO', 'Demo study');
insert into public.sites (project_id, short_code, name, country) values (public.zz_project('DEMO'), 'ROOF-2', 'Example Roof', 'Canada');
select is((select site_code from public.sites where name = 'Example Roof'), 'DEMO_ROOF-2', 'projects without regions use their own codes');
select throws_ok($$insert into public.sites (project_id, region, number, name, country) values (public.zz_project('DEMO'), 'AF', 1, 'X', 'Ghana')$$,
  '23514', null, '... and do not borrow another project''s regions');
select throws_ok($$update public.projects set code = 'DEMO2' where code = 'DEMO'$$, '42501', null, 'a project with sites keeps its code');
select lives_ok($$update public.projects set name = 'Demo study, renamed' where code = 'DEMO'$$, '... but can be renamed');

-- ---------------------------------------------------------------------------
-- A contributor's work is pending; an editor approves or denies it.
-- ---------------------------------------------------------------------------
select public.zz_as(2);
select lives_ok($$insert into public.sites (project_id, region, number, name, country) values (public.zz_project('GAPS'), 'EE', 91, 'New Site', 'Poland')$$,
  'a contributor adds a site');
select ok((select needs_review from public.sites where name = 'New Site'), '... which is pending');
select lives_ok($$insert into public.people (full_name, kind, phone) values ('New Contact', 'site_contact', '+1 555 0100')$$,
  'a Sites contributor adds a site contact to People');
select ok((select needs_review from public.people where full_name = 'New Contact'), '... pending too');
select throws_ok($$insert into public.people (full_name, kind) values ('Not Mine', 'lab_member')$$, '42501', null, '... but no other kind of person');
select lives_ok($$update public.people set phone = '+1 555 0199' where full_name = 'New Contact'$$, '... and corrects their phone');
update public.people set full_name = 'Hacked' where kind <> 'site_contact';
select is((select count(*)::int from public.people where full_name = 'Hacked'), 0, '... but nobody else''s record');
select lives_ok($$insert into public.site_contacts (site_id, person_id, started_on)
  select s.id, p.id, '2026-01-01' from public.sites s, public.people p where s.name = 'New Site' and p.full_name = 'New Contact'$$,
  'a contributor links the contact to the site');
select ok((select bool_and(needs_review) from public.site_contacts), '... pending');
select throws_ok($$insert into public.site_contacts (site_id, person_id)
  select site_id, person_id from public.site_contacts$$, '23505', null, 'nobody is a current contact twice');
select throws_ok($$update public.site_contacts set ended_on = '2025-01-01'$$, '23514', null, 'a contact cannot end before it starts');
select throws_ok($$select public.approve_changes(public.zz_pending('sites'))$$, '42501', null, 'a contributor cannot approve');
delete from public.sites where name = 'New Site';
select is((select count(*)::int from public.sites where name = 'New Site'), 1, '... or delete');

select public.zz_as(4);
select is(public.approve_changes(public.zz_pending('site_contacts')), 1, 'an editor approves the contact');
select ok(not (select bool_or(needs_review) from public.site_contacts), '... and it is no longer pending');
select is(public.deny_changes(public.zz_pending('sites')), 1, 'the editor denies the new site');
select is((select count(*)::int from public.sites where name = 'New Site'), 0, '... and it is gone');
select is((select count(*)::int from public.site_contacts), 0, '... with its contacts');
select is((select count(*)::int from public.audit_log where table_name = 'site_contacts' and action = 'delete'), 1, '... which stay in the history');

select public.zz_as(2);
update public.sites set name = 'Example Hill (new name)', number = 92 where site_code = 'GAPS_AF91';
select ok((select needs_review from public.sites where site_code = 'GAPS_AF92'), 'a contributor''s edit is pending');
select public.zz_as(4);
select is(public.deny_changes(public.zz_pending('sites')), 1, 'denying the edit');
select is((select name || ' ' || site_code from public.sites where name like 'Example Hill%'), 'Example Hill GAPS_AF91', '... brings back name and code');

-- ---------------------------------------------------------------------------
-- Everyone else.
-- ---------------------------------------------------------------------------
select public.zz_as(3);
select ok((select count(*) from public.sites) > 0, 'a viewer sees sites');
select throws_ok($$insert into public.sites (project_id, region, number, name, country) values (public.zz_project('GAPS'), 'AF', 95, 'X', 'Ghana')$$,
  '42501', null, 'a viewer cannot add sites');
update public.sites set name = 'Hacked';
select is((select count(*)::int from public.sites where name = 'Hacked'), 0, '... or change them');
select throws_ok($$insert into public.people (full_name, kind) values ('X', 'site_contact')$$, '42501', null, '... or add contacts');
select public.zz_as(5);
select ok((select count(*) from public.sites) > 0, 'other apps'' people can read sites');
select is((select count(*)::int from public.audit_log where app = 'sites'), 0, '... but not their history');
select throws_ok($$insert into public.sites (project_id, region, number, name, country) values (public.zz_project('GAPS'), 'AF', 95, 'X', 'Ghana')$$,
  '42501', null, '... or add any');
select public.zz_as(6);
select is((select count(*)::int from public.sites) + (select count(*)::int from public.site_contacts), 0, 'a login without roles sees nothing');

select public.zz_as(1);
delete from public.sites where name = 'Example Roof';
select is((select count(*)::int from public.sites where name = 'Example Roof'), 0, 'the admin deletes a mistaken site');
-- An import is one insert of many rows: all of them or none.
select throws_ok($$insert into public.sites (project_id, region, number, name, country)
  select public.zz_project('GAPS'), 'WE', g, 'Import ' || g, 'Canada' from unnest(array[95, 96, 96]) g$$, '23505', null, 'an import with a repeated code fails');
select is((select count(*)::int from public.sites where name like 'Import%'), 0, '... and adds nothing');

reset role;
set local role anon;
select throws_ok('select * from public.sites', '42501', null, 'visitors cannot read sites');
select throws_ok('select * from public.site_contacts', '42501', null, '... or contacts');
reset role;

select * from finish();
rollback;
