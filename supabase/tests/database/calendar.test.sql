-- Tests for 20261223220000_calendar_app.sql: lists and limits, who may do what, approval
-- only for years that are over, and the import. Made-up data only.
-- Run by CI with `supabase test db`; everything is rolled back at the end.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, raw_user_meta_data, aud, role) values
  ('00000000-0000-4000-b000-000000000001', 'admin@example.org',  '{"full_name":"Test Admin"}',           'authenticated', 'authenticated'),
  ('00000000-0000-4000-b000-000000000002', 'contr@example.org',  '{"full_name":"Calendar Contributor"}', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-b000-000000000003', 'viewer@example.org', '{"full_name":"Calendar Viewer"}',      'authenticated', 'authenticated'),
  ('00000000-0000-4000-b000-000000000004', 'editor@example.org', '{"full_name":"Calendar Editor"}',      'authenticated', 'authenticated'),
  ('00000000-0000-4000-b000-000000000005', 'other@example.org',  '{"full_name":"Sites Contributor"}',    'authenticated', 'authenticated'),
  ('00000000-0000-4000-b000-000000000006', 'norole@example.org', '{"full_name":"No Role"}',              'authenticated', 'authenticated');
insert into public.hub_admin (person_id) select id from public.people where email = 'admin@example.org';
insert into public.app_roles (person_id, app, role)
  select p.id, r.app, r.role from public.people p
  join (values ('contr@example.org', 'calendar', 'contributor'), ('viewer@example.org', 'calendar', 'viewer'),
               ('editor@example.org', 'calendar', 'editor'),     ('other@example.org', 'sites', 'contributor')) as r (email, app, role)
    on r.email = p.email;

create function public.zz_as(n int) returns text language sql as
$$ select set_config('request.jwt.claims', format('{"sub":"00000000-0000-4000-b000-%s","role":"authenticated"}', lpad(n::text, 12, '0')), true) $$;
create function public.zz_project(c text) returns uuid language sql as $$ select id from public.projects where code = c $$;
create function public.zz_pending(t text) returns bigint[] language sql as
$$ select array_agg(id order by id) from public.audit_log where review_status = 'needs_review' and table_name = t $$;
-- The current year as the database sees it, so the tests hold in any year.
create function public.zz_year() returns int language sql as
$$ select extract(year from now() at time zone 'America/Toronto')::int $$;
create function public.zz_add(y int, q int, s text) returns void language sql as
$$ insert into public.calendar_entries (project_id, year, quarter, last_quarter, sampler)
   values (public.zz_project('GAPS'), y, q, q, s) $$;
grant execute on function public.zz_as(int), public.zz_project(text), public.zz_pending(text), public.zz_year(),
  public.zz_add(int, int, text) to authenticated;

select is((select count(*)::int from public.vocab where list = 'sampler_media' and code = 'PUFmetal'), 1, 'PUFmetal is a sampler');
select is((select count(*)::int from public.vocab where list = 'calendar_status'), 3, 'three statuses');

set local role authenticated;

-- ---------------------------------------------------------------------------
-- An editor fills in a past year.
-- ---------------------------------------------------------------------------
select public.zz_as(4);
select lives_ok($$select public.zz_add(2010, 1, 'PUF')$$, 'an editor adds a deployment');
select ok(not (select needs_review or archive or removed from public.calendar_entries), '... which is not pending, archived or removed');
select is((select status from public.calendar_entries), 'planned', 'planned unless said otherwise');
select lives_ok($$select public.zz_add(2010, 1, 'SIP')$$, 'two samplers in one quarter');
select throws_ok($$select public.zz_add(2010, 1, 'SIP')$$, '23505', null, '... but not the same one twice');
select lives_ok($$insert into public.calendar_entries (project_id, year, quarter, last_quarter, sampler, status)
  values (public.zz_project('GAPS'), 2010, 1, 4, 'PUFmetal', 'executed')$$, 'one sample over the whole year');
select throws_ok($$insert into public.calendar_entries (project_id, year, quarter, last_quarter, sampler)
  values (public.zz_project('GAPS'), 2010, 3, 2, 'PUF')$$, '23514', null, 'the last quarter is not before the first');
select throws_ok($$select public.zz_add(2010, 5, 'PUF')$$, '23514', null, 'there are four quarters');
select throws_ok($$select public.zz_add(2010, 2, 'XYZ')$$, '23514', null, 'the sampler must be in the list');
select throws_ok($$update public.calendar_entries set status = 'maybe'$$, '23514', null, 'the status must be in the list');
select throws_ok($$update public.calendar_entries set year = 2011 where sampler = 'PUF'$$, '42501', null, 'an entry stays in its year');
select throws_ok($$update public.calendar_entries set sampler = 'PDMS' where sampler = 'PUF'$$, '42501', null, '... and keeps its sampler');
select lives_ok($$insert into public.calendar_notes (project_id, year, note) values (public.zz_project('GAPS'), 2010, 'Example comment')$$,
  'a comment for the year');
select throws_ok($$insert into public.calendar_notes (project_id, year, note) values (public.zz_project('GAPS'), 2010, 'Again')$$,
  '23505', null, '... only one');
select throws_ok($$update public.calendar_notes set year = 2011$$, '42501', null, '... which stays in its year');

-- ---------------------------------------------------------------------------
-- A contributor: planning is free, past years are pending.
-- ---------------------------------------------------------------------------
select public.zz_as(2);
select lives_ok($$select public.zz_add(public.zz_year() + 1, 1, 'PUF')$$, 'a contributor plans next year');
select lives_ok($$select public.zz_add(public.zz_year(), 1, 'PUF')$$, '... and this year');
update public.calendar_entries set status = 'cancelled' where year = public.zz_year() + 1;
update public.calendar_entries set status = 'executed' where year = public.zz_year();
insert into public.calendar_notes (project_id, year, note) values (public.zz_project('GAPS'), public.zz_year() + 1, 'Plan');
select is((select count(*)::int from public.calendar_entries where needs_review) + (select count(*)::int from public.calendar_notes where needs_review),
  0, '... and none of it waits for approval');
select is((select count(*)::int from public.audit_log where table_name in ('calendar_entries', 'calendar_notes') and review_status = 'needs_review'),
  0, '... in the history either');

select lives_ok($$select public.zz_add(public.zz_year() - 1, 2, 'SIP')$$, 'a contributor adds to last year');
select ok((select needs_review from public.calendar_entries where year = public.zz_year() - 1), '... which is pending');
update public.calendar_entries set removed = true where year = 2010 and sampler = 'SIP';
select ok((select needs_review from public.calendar_entries where year = 2010 and sampler = 'SIP'), 'taking a sampler off a past year is pending');
update public.calendar_entries set needs_review = false;
select is((select count(*)::int from public.calendar_entries where needs_review), 2, '... and nobody can clear that by hand');
update public.calendar_notes set note = 'Changed' where year = 2010;
select ok((select needs_review from public.calendar_notes where year = 2010), 'so is changing its comment');
select throws_ok($$update public.calendar_entries set year = public.zz_year() + 2 where year = 2010$$, '42501', null,
  'a past entry cannot be moved to a year without approval');
select throws_ok($$select public.approve_changes(public.zz_pending('calendar_entries'))$$, '42501', null, 'a contributor cannot approve');
delete from public.calendar_entries;
select is((select count(*)::int from public.calendar_entries), 6, '... or delete');

select public.zz_as(4);
select is(public.approve_changes(public.zz_pending('calendar_notes')), 1, 'an editor approves the comment');
select is((select note from public.calendar_notes where year = 2010), 'Changed', '... which stays');
select is(public.deny_changes(public.zz_pending('calendar_entries')), 2, 'the editor denies the other two');
select ok(not (select removed from public.calendar_entries where year = 2010 and sampler = 'SIP'), '... so the sampler is back');
select is((select count(*)::int from public.calendar_entries where year = public.zz_year() - 1), 0, '... and the new one is gone');
select is((select count(*)::int from public.calendar_entries where needs_review), 0, '... with nothing left pending');

-- The rule for the Calendar changes nothing elsewhere.
select public.zz_as(5);
select lives_ok($$insert into public.sites (project_id, region, number, name, country) values (public.zz_project('GAPS'), 'EE', 91, 'Example', 'Poland')$$,
  'a Sites contributor adds a site');
select ok((select needs_review from public.sites where name = 'Example'), '... still pending as always');
select throws_ok($$select public.zz_add(2030, 1, 'PUF')$$, '42501', null, 'other apps'' contributors cannot add to the calendar');
select is((select count(*)::int from public.calendar_entries), 0, '... or read it, unless they are lab members or students');

-- ---------------------------------------------------------------------------
-- Everyone else, and the import.
-- ---------------------------------------------------------------------------
select public.zz_as(3);
select ok((select count(*) from public.calendar_entries) > 0, 'a viewer sees the calendar');
select throws_ok($$select public.zz_add(2030, 1, 'PUF')$$, '42501', null, 'a viewer cannot add');
update public.calendar_entries set status = 'cancelled';
select is((select count(*)::int from public.calendar_entries where status = 'cancelled'), 1, '... or change anything');
select throws_ok($$select public.import_calendar(jsonb_build_array(jsonb_build_object('project_id', public.zz_project('GAPS'), 'year', 2012,
  'quarter', 1, 'last_quarter', 1, 'sampler', 'PUF', 'status', 'executed')))$$, '42501', null, '... or import');
select public.zz_as(6);
select is((select count(*)::int from public.calendar_entries) + (select count(*)::int from public.calendar_notes), 0, 'a login without roles sees nothing');

select public.zz_as(1);
select is(public.import_calendar(
  jsonb_build_array(
    jsonb_build_object('project_id', public.zz_project('GAPS-MC'), 'year', 2019, 'quarter', 1, 'last_quarter', 4, 'sampler', 'PUFmetal', 'archive', false, 'status', 'executed'),
    jsonb_build_object('project_id', public.zz_project('GAPS-MC'), 'year', 2019, 'quarter', 2, 'last_quarter', 2, 'sampler', 'PUF', 'archive', true, 'status', 'executed')),
  jsonb_build_array(jsonb_build_object('project_id', public.zz_project('GAPS-MC'), 'year', 2019, 'note', 'Imported'))),
  3, 'the admin imports entries and a comment');
select ok((select archive from public.calendar_entries where year = 2019 and sampler = 'PUF'), '... with their marks');
select throws_ok($$select public.import_calendar(
  jsonb_build_array(jsonb_build_object('project_id', public.zz_project('GAPS-MC'), 'year', 2020, 'quarter', 1, 'last_quarter', 1, 'sampler', 'PUF', 'status', 'executed')),
  jsonb_build_array(jsonb_build_object('project_id', public.zz_project('GAPS-MC'), 'year', 2019, 'note', 'Twice')))$$,
  '23505', null, 'an import that clashes fails');
select is((select count(*)::int from public.calendar_entries where year = 2020), 0, '... and adds nothing');

reset role;
set local role anon;
select throws_ok('select * from public.calendar_entries', '42501', null, 'visitors cannot read the calendar');
select throws_ok('select * from public.calendar_notes', '42501', null, '... or its comments');
reset role;

select * from finish();
rollback;
