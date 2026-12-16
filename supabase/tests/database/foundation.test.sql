-- Security and history tests for the foundation migration.
-- Run by CI with `supabase test db` against a fresh local database.
-- Every test runs inside one transaction that is rolled back at the end.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

-- ---------------------------------------------------------------------------
-- Setup (as the database owner): six logins with made-up example addresses.
-- ---------------------------------------------------------------------------
insert into auth.users (id, email, raw_user_meta_data, aud, role) values
  ('00000000-0000-4000-a000-000000000001', 'admin@example.org',  '{"full_name":"Test Admin"}',  'authenticated', 'authenticated'),
  ('00000000-0000-4000-a000-000000000002', 'peoed@example.org',  '{"full_name":"People Editor"}', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-a000-000000000003', 'sitevw@example.org', '{"full_name":"Sites Viewer"}', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-a000-000000000004', 'norole@example.org', '{}',                           'authenticated', 'authenticated'),
  ('00000000-0000-4000-a000-000000000005', 'siteed@example.org', '{"full_name":"Sites Editor"}', 'authenticated', 'authenticated');

select is(
  (select count(*)::int from public.people where user_id is not null), 5,
  'every new login gets a people record');
select is(
  (select full_name from public.people where email = 'norole@example.org'), 'norole',
  'a login without a name is named after its email');

-- A person without a login, then a login with the same email: they are linked.
insert into public.people (full_name, email, kind) values ('Site Operator', 'op@example.org', 'site_contact');
insert into auth.users (id, email, aud, role) values
  ('00000000-0000-4000-a000-000000000006', 'OP@example.org', 'authenticated', 'authenticated');
select is(
  (select user_id from public.people where full_name = 'Site Operator'),
  '00000000-0000-4000-a000-000000000006'::uuid,
  'a new login is linked to the existing person with the same email');
select is((select count(*)::int from public.people), 6, 'no duplicate person was created');

insert into public.hub_admin (person_id)
  select id from public.people where email = 'admin@example.org';
insert into public.app_roles (person_id, app, role)
  select id, 'people', 'editor' from public.people where email = 'peoed@example.org';
insert into public.app_roles (person_id, app, role)
  select id, 'sites', 'viewer' from public.people where email = 'sitevw@example.org';
insert into public.app_roles (person_id, app, role)
  select id, 'sites', 'editor' from public.people where email = 'siteed@example.org';

select throws_ok(
  $$insert into public.hub_admin (person_id) select id from public.people where email = 'peoed@example.org'$$,
  '23505', null, 'there can only be one admin row');
select throws_ok(
  $$update public.hub_admin set person_id = (select id from public.people where full_name = 'Site Operator' and false)$$,
  '23514', null, 'the admin cannot be emptied');

select ok((select is_locked from public.projects where code = 'GAPS'), 'networks are locked once saved');
select is((select count(*)::int from public.vocab where list = 'region'), 10, 'regions exist for GAPS and GAPS-MC');

-- ---------------------------------------------------------------------------
-- Anonymous visitors get nothing but the keep-alive.
-- ---------------------------------------------------------------------------
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);

select throws_ok('select * from public.people',    '42501', null, 'anon cannot read people');
select throws_ok('select * from public.projects',  '42501', null, 'anon cannot read projects');
select throws_ok('select * from public.vocab',     '42501', null, 'anon cannot read vocab');
select throws_ok('select * from public.apps',      '42501', null, 'anon cannot read apps');
select throws_ok('select * from public.app_roles', '42501', null, 'anon cannot read app_roles');
select throws_ok('select * from public.hub_admin', '42501', null, 'anon cannot read hub_admin');
select throws_ok('select * from public.audit_log', '42501', null, 'anon cannot read audit_log');
select throws_ok($$insert into public.projects (code, name) values ('X', 'X')$$, '42501', null, 'anon cannot write');
select throws_ok('select public.my_access()',      '42501', null, 'anon cannot call my_access');
select throws_ok($$select public.approve_review('projects', gen_random_uuid())$$, '42501', null, 'anon cannot approve');
select is(public.keep_alive(), 'ok', 'anon can call keep_alive');

-- ---------------------------------------------------------------------------
-- Signed in without any role.
-- ---------------------------------------------------------------------------
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a000-000000000004","role":"authenticated"}', true);

select is((select count(*)::int from public.people), 1, 'no role: sees only their own person record');
select is((select count(*)::int from public.projects), 0, 'no role: sees no projects');
select is((select count(*)::int from public.vocab), 0, 'no role: sees no lists');
select is((select count(*)::int from public.apps), 10, 'no role: sees the app tiles');
select is((select count(*)::int from public.audit_log), 0, 'no role: sees no history');
select is(public.my_access() -> 'roles', '[]'::jsonb, 'no role: my_access lists no roles');
select ok(public.my_access() -> 'person' <> 'null'::jsonb, 'no role: my_access knows the person');

-- ---------------------------------------------------------------------------
-- Sites viewer: reads, never writes.
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a000-000000000003","role":"authenticated"}', true);

select is((select count(*)::int from public.projects), 2, 'viewer sees GAPS and GAPS-MC');
select is((select count(*)::int from public.people), 6, 'viewer sees everyone (contacts are visible to all with access)');
select lives_ok($$update public.projects set name = 'Changed by viewer' where code = 'GAPS'$$, 'viewer update runs');
select isnt((select name from public.projects where code = 'GAPS'), 'Changed by viewer', '... but changes nothing');
select throws_ok($$insert into public.projects (code, name) values ('VIEW', 'x')$$, '42501', null, 'viewer cannot add projects');
select throws_ok($$insert into public.vocab (list, code, label) values ('region', 'XX', 'x')$$, '42501', null, 'viewer cannot edit lists');
select throws_ok(
  $$insert into public.app_roles (person_id, app, role) select id, 'sites', 'editor' from public.people where email = 'sitevw@example.org'$$,
  '42501', null, 'viewer cannot give themself a role');
select ok((select count(*) from public.audit_log where app = 'sites') > 0, 'sites viewer reads sites history');
select is((select count(*)::int from public.audit_log where app = 'people'), 0, 'sites viewer cannot read people history');
select is(public.my_access() ->> 'is_admin', 'false', 'viewer is not admin');

-- ---------------------------------------------------------------------------
-- People editor: edits people, cannot escalate.
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a000-000000000002","role":"authenticated"}', true);

select lives_ok(
  $$insert into public.people (full_name, initials, kind, created_by)
    values ('New Student', 'NS', 'student', (select person_id from public.hub_admin))$$,
  'people editor adds a person');
select is(
  (select created_by from public.people where initials = 'NS'),
  (select id from public.people where email = 'peoed@example.org'),
  'created_by is set by the database, not by the browser');
select throws_ok($$insert into public.people (full_name, kind) values ('Bad kind', 'alien')$$,
  '23514', null, 'a value outside the person_kind list is refused');
select throws_ok(
  $$insert into public.people (full_name, user_id) values ('Hijack', '00000000-0000-4000-a000-000000000004')$$,
  '42501', null, 'editor cannot link a login');
select throws_ok(
  $$update public.people set user_id = '00000000-0000-4000-a000-000000000002' where email = 'norole@example.org'$$,
  '42501', null, 'editor cannot move a login');
select throws_ok(
  $$update public.people set active = false where id = (select person_id from public.hub_admin)$$,
  '42501', null, 'editor cannot change the admin''s record');
select lives_ok(
  $$update public.hub_admin set person_id = (select id from public.people where email = 'peoed@example.org')$$,
  'editor attempt to become admin runs');
select is(
  (select p.email from public.hub_admin h join public.people p on p.id = h.person_id), 'admin@example.org',
  '... but the admin is unchanged');
select throws_ok(
  $$insert into public.app_roles (person_id, app, role) select id, 'sites', 'editor' from public.people where email = 'peoed@example.org'$$,
  '42501', null, 'editor cannot give roles');
select throws_ok(
  $$insert into public.audit_log (table_name, record_id, action) values ('people', gen_random_uuid(), 'insert')$$,
  '42501', null, 'nobody can write the history directly');
select throws_ok($$delete from public.audit_log$$, '42501', null, 'nobody can delete the history');

-- ---------------------------------------------------------------------------
-- Sites editor: edits a locked record; the edit saves and is marked for review.
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a000-000000000005","role":"authenticated"}', true);

select lives_ok($$update public.projects set description = 'Edited by sites editor' where code = 'GAPS'$$,
  'sites editor edits a locked project');
select is((select description from public.projects where code = 'GAPS'), 'Edited by sites editor', 'the edit is saved at once');
select ok((select needs_review from public.projects where code = 'GAPS'), 'the record is marked Needs review');
select is(
  (select review_status from public.audit_log
    where table_name = 'projects' and action = 'update' order by id desc limit 1),
  'needs_review', 'the history entry needs review');
select lives_ok($$update public.projects set needs_review = false, is_locked = false where code = 'GAPS'$$,
  'editor tries to clear the marker and unlock');
select ok((select needs_review and is_locked from public.projects where code = 'GAPS'), '... but cannot');
select lives_ok($$insert into public.projects (code, name, is_locked) values ('TEST', 'Test project', false)$$,
  'sites editor adds a project');
select ok((select is_locked from public.projects where code = 'TEST'), 'a new project is locked on save');
select ok(not (select needs_review from public.projects where code = 'TEST'), 'a new project needs no review');
select lives_ok($$delete from public.projects where code = 'TEST'$$, 'editor delete of a locked project runs');
select is((select count(*)::int from public.projects where code = 'TEST'), 1, '... but changes nothing');
select throws_ok($$select public.approve_review('projects', (select id from public.projects where code = 'GAPS'))$$,
  '42501', null, 'editor cannot approve');
select throws_ok($$select public.rollback_record((select max(id) from public.audit_log))$$,
  '42501', null, 'editor cannot roll back');

-- ---------------------------------------------------------------------------
-- Admin: sees the queue, rolls back, approves, edits without a marker.
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a000-000000000001","role":"authenticated"}', true);

select is(public.my_access() ->> 'is_admin', 'true', 'admin is admin');
select ok((select count(*) from public.audit_log where review_status = 'needs_review') >= 1, 'admin sees the review queue');

select lives_ok(
  $$select public.rollback_record(
      (select id from public.audit_log where table_name = 'projects' and review_status = 'needs_review' order by id desc limit 1),
      'before', 'Test rollback')$$,
  'admin rolls the change back');
select is((select description from public.projects where code = 'GAPS'), 'GAPS Year = year - 2004 (Y1 = 2005).',
  'the description is restored');
select ok(not (select needs_review from public.projects where code = 'GAPS'), 'the marker is cleared');
select is(
  (select count(*)::int from public.audit_log where table_name = 'projects' and review_status = 'needs_review'), 0,
  'no pending review is left');
select ok(
  exists (select 1 from public.audit_log where table_name = 'projects' and review_status = 'rolled_back'),
  'the change is marked rolled back');

-- An editor change, then approval.
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a000-000000000005","role":"authenticated"}', true);
update public.projects set name = 'GAPS Megacities network' where code = 'GAPS-MC';
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a000-000000000001","role":"authenticated"}', true);
select lives_ok(
  $$select public.approve_review('projects', (select id from public.projects where code = 'GAPS-MC'), 'Fine')$$,
  'admin approves');
select ok(not (select needs_review from public.projects where code = 'GAPS-MC'), 'approval clears the marker');
select is((select name from public.projects where code = 'GAPS-MC'), 'GAPS Megacities network', 'approval keeps the edit');
select is(
  (select review_status from public.audit_log where table_name = 'projects' and new_values ->> 'name' = 'GAPS Megacities network'),
  'approved', 'the history entry is approved');

select lives_ok($$update public.projects set start_year = 2005 where code = 'GAPS'$$, 'admin runs a no-op update');
select lives_ok($$update public.projects set description = 'Admin edit' where code = 'GAPS'$$, 'admin edits a locked record');
select ok(not (select needs_review from public.projects where code = 'GAPS'), 'admin edits need no review');

-- Restoring a deleted record.
select lives_ok($$delete from public.projects where code = 'TEST'$$, 'admin deletes a project');
select lives_ok(
  $$select public.rollback_record(
      (select id from public.audit_log where table_name = 'projects' and action = 'delete' order by id desc limit 1), 'before')$$,
  'admin restores it');
select is((select name from public.projects where code = 'TEST'), 'Test project', 'the deleted project is back');

-- Handing over the admin role.
select throws_ok(
  $$update public.hub_admin set person_id = (select id from public.people where initials = 'NS')$$,
  '23514', null, 'the admin cannot be handed to a person without a login');

select * from finish();
rollback;
