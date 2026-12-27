-- Tests for 20261223170000_contributors_and_review.sql: contributors' changes are
-- pending, editors approve and deny (many at once, and only in their own app), nothing
-- unseen is lost, and nobody can use reviews to gain rights.
-- Run by CI with `supabase test db`; everything is rolled back at the end.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, raw_user_meta_data, aud, role) values
  ('00000000-0000-4000-b000-000000000001', 'admin@example.org',   '{"full_name":"Test Admin"}',         'authenticated', 'authenticated'),
  ('00000000-0000-4000-b000-000000000002', 'student@example.org', '{"full_name":"Sites Contributor"}',  'authenticated', 'authenticated'),
  ('00000000-0000-4000-b000-000000000003', 'viewer@example.org',  '{"full_name":"People Viewer"}',      'authenticated', 'authenticated'),
  ('00000000-0000-4000-b000-000000000004', 'editor@example.org',  '{"full_name":"Sites Editor"}',       'authenticated', 'authenticated'),
  ('00000000-0000-4000-b000-000000000005', 'peoed@example.org',   '{"full_name":"People Editor"}',      'authenticated', 'authenticated'),
  ('00000000-0000-4000-b000-000000000006', 'peoco@example.org',   '{"full_name":"Second Sites Contributor"}', 'authenticated', 'authenticated');
insert into public.hub_admin (person_id) select id from public.people where email = 'admin@example.org';
insert into public.app_roles (person_id, app, role)
  select p.id, r.app, r.role from public.people p
  join (values ('student@example.org', 'sites',  'contributor'), ('viewer@example.org', 'people', 'viewer'),
               ('editor@example.org',  'sites',  'editor'),      ('peoed@example.org',  'people', 'editor'),
               ('peoco@example.org',   'sites',  'contributor')) as r (email, app, role) on r.email = p.email;
select throws_ok(
  $$insert into public.app_roles (person_id, app, role) select id, 'sites', 'boss' from public.people where email = 'viewer@example.org'$$,
  '23514', null, 'only the known roles exist');

-- Signs in as someone (test helper; gone after the rollback).
create function public.zz_as(n int) returns text language sql as
$$ select set_config('request.jwt.claims', format('{"sub":"00000000-0000-4000-b000-%s","role":"authenticated"}', lpad(n::text, 12, '0')), true) $$;
grant execute on function public.zz_as(int) to authenticated;
-- The pending changes whose new description or name matches.
create function public.zz_ids(what text) returns bigint[] language sql as
$$ select array_agg(id order by id) from public.audit_log where review_status = 'needs_review'
     and (new_values ->> 'description' like what or new_values ->> 'code' like what or new_values ->> 'full_name' like what) $$;
grant execute on function public.zz_ids(text) to authenticated;

set local role authenticated;

-- ---------------------------------------------------------------------------
-- A contributor enters many records; the editor approves them together.
-- ---------------------------------------------------------------------------
select public.zz_as(2);
select lives_ok($$insert into public.projects (code, name) select 'BATCH-' || g, 'Batch ' || g from generate_series(1, 25) g$$,
  'a contributor adds 25 records at once');
select is((select count(*)::int from public.projects where needs_review), 25, 'all show at once and are pending');
select throws_ok($$select public.approve_changes(public.zz_ids('BATCH-%'))$$, '42501', null, 'a contributor cannot approve');
select throws_ok($$select public.deny_changes(public.zz_ids('BATCH-%'))$$, '42501', null, '... or deny');

select set_config('test.batch', array_to_string(public.zz_ids('BATCH-%'), ','), true);

select public.zz_as(3);
select throws_ok($$select public.approve_changes(string_to_array(current_setting('test.batch'), ',')::bigint[])$$, '42501', null, 'a viewer of another app cannot approve');
select public.zz_as(5);
select throws_ok($$select public.approve_changes(string_to_array(current_setting('test.batch'), ',')::bigint[])$$, '42501', null, 'an editor of another app cannot approve');

select public.zz_as(4);
select is(public.approve_changes(public.zz_ids('BATCH-1%')), 11, 'the editor approves a selection (1, 10 to 19)');
select is((select count(*)::int from public.projects where needs_review), 14, '... and only those are done');
select is(public.deny_changes(public.zz_ids('BATCH-2')), 1, 'the editor denies one');
select is((select count(*)::int from public.projects where code = 'BATCH-2'), 0, '... and the new record is gone');
select is(public.approve_changes(public.zz_ids('BATCH-%')), 13, 'the rest are approved together');
select is((select count(*)::int from public.projects where needs_review), 0, 'nothing is pending');
select is((select reviewed_by from public.audit_log where new_values ->> 'code' = 'BATCH-1'),
  (select id from public.people where full_name = 'Sites Editor'), 'the history says who approved');

-- Editors' own work needs no review.
select lives_ok($$insert into public.projects (code, name) values ('ED', 'By an editor')$$, 'an editor adds a record');
select ok(not (select needs_review from public.projects where code = 'ED'), '... which is not pending');

-- ---------------------------------------------------------------------------
-- Changes on one record.
-- ---------------------------------------------------------------------------
select public.zz_as(2);
update public.projects set description = 'edit one'   where code = 'GAPS';
update public.projects set description = 'edit two'   where code = 'GAPS';
update public.projects set description = 'edit three' where code = 'GAPS';

-- Modify before approving: the editor's fix keeps the marker until they approve.
select public.zz_as(4);
select throws_ok($$select public.deny_changes(public.zz_ids('edit two'))$$, 'HH409', null,
  'denying stops when there are newer changes the reviewer did not pick');
select is(public.deny_changes(public.zz_ids('edit t%')), 2, 'denying the last two works');
select is((select description from public.projects where code = 'GAPS'), 'edit one', 'the record is back to the first edit');
select ok((select needs_review from public.projects where code = 'GAPS'), 'the first edit is still pending');
select lives_ok($$update public.projects set description = 'edit one, corrected', needs_review = false where code = 'GAPS'$$, 'the editor corrects it');
select ok((select needs_review from public.projects where code = 'GAPS'), '... it stays pending until approved');
select throws_ok($$select public.deny_changes(public.zz_ids('edit one'))$$, 'HH409', null, 'denying would lose the correction, so it asks');
select is(public.approve_changes(public.zz_ids('edit one')), 1, 'the editor approves');
select ok(not (select needs_review from public.projects where code = 'GAPS'), '... and the marker is cleared');
select is((select description from public.projects where code = 'GAPS'), 'edit one, corrected', 'the correction is kept');

-- A change made while the reviewer was looking stays pending.
select public.zz_as(2);
update public.projects set description = 'seen' where code = 'GAPS-MC';
select set_config('test.seen', (public.zz_ids('seen'))[1]::text, true);
update public.projects set description = 'not seen' where code = 'GAPS-MC';
select public.zz_as(4);
select is(public.approve_changes(array[current_setting('test.seen')::bigint]), 1, 'the editor approves what they saw');
select ok((select needs_review from public.projects where code = 'GAPS-MC'), 'the newer change is still pending');
select is(public.deny_changes(array[current_setting('test.seen')::bigint, (public.zz_ids('not seen'))[1]], null, true), 1, 'denying it, with force');
select is((select description from public.projects where code = 'GAPS-MC'), 'seen', '... goes back to the approved change');

-- Deleting a record closes what was pending on it.
select public.zz_as(2);
insert into public.projects (code, name) values ('GONE', 'Soon gone');
select public.zz_as(1);
delete from public.projects where code = 'GONE';
select is((select review_status from public.audit_log where action = 'insert' and new_values ->> 'code' = 'GONE'), 'rolled_back', 'a deleted record leaves nothing pending');

-- ---------------------------------------------------------------------------
-- People: site contacts added by Sites contributors wait too, and reviews never give
-- extra rights.
-- ---------------------------------------------------------------------------
select public.zz_as(6);
select lives_ok($$insert into public.people (full_name, kind) values ('New Operator', 'site_contact')$$, 'a Sites contributor adds a site contact');
select ok((select needs_review from public.people where full_name = 'New Operator'), '... pending');
select throws_ok($$insert into public.people (full_name, kind) values ('Not Mine', 'visitor')$$, '42501', null, '... but nobody else');
select lives_ok($$insert into public.people (full_name, kind) values ('Wrong Entry', 'site_contact')$$, 'a contributor adds another');

select public.zz_as(5);
select is(public.approve_changes(public.zz_ids('New Operator')), 1, 'a People editor approves');
select is(public.deny_changes(public.zz_ids('Wrong Entry')), 1, '... and denies');
select is((select count(*)::int from public.people where full_name = 'Wrong Entry'), 0, 'the denied person is gone');
select throws_ok(
  $$select public.rollback_record((select id from public.audit_log where table_name = 'app_roles' limit 1), 'before')$$,
  '42501', null, 'a People editor cannot restore roles');
select throws_ok(
  $$select public.rollback_record((select id from public.audit_log where table_name = 'hub_admin' limit 1), 'after')$$,
  '42501', null, '... or the admin role');
select throws_ok(
  $$select public.rollback_record((select id from public.audit_log where table_name = 'vocab' limit 1), 'before')$$,
  '42501', null, '... or lists');
select throws_ok($$select public.rollback_record(-1)$$, '42501', null, 'an unknown change is refused the same way');

-- Restoring an old version of a person keeps their login.
select public.zz_as(1);
update public.people set user_id = null where full_name = 'People Viewer';
update public.people set full_name = 'Old Spelling' where full_name = 'People Viewer';
update public.people set full_name = 'New Spelling', user_id = '00000000-0000-4000-b000-000000000003'
  where full_name = 'Old Spelling';
select public.zz_as(5);
select lives_ok(
  $$select public.rollback_record(
      (select max(id) from public.audit_log where table_name = 'people' and new_values ->> 'full_name' = 'Old Spelling'), 'after')$$,
  'an editor restores an old version of a person');
select is((select count(*)::int from public.people where full_name = 'Old Spelling'), 1, '... the name is restored');
select ok((select d.has_login from public.people_details() d join public.people p using (id) where p.full_name = 'Old Spelling'),
  '... and the login stays linked');

-- ---------------------------------------------------------------------------
-- The admin row and list codes.
-- ---------------------------------------------------------------------------
select public.zz_as(1);
select throws_ok(
  $$select public.rollback_record(
      (select min(id) from public.audit_log where table_name = 'hub_admin' and action = 'insert'), 'before')$$,
  '42501', null, 'the admin row cannot be removed through a rollback');
select is(public.my_access() ->> 'is_admin', 'true', '... and the admin is still admin');
select throws_ok(
  $$update public.vocab set code = 'member' where list = 'person_kind' and code = 'lab_member'$$,
  '42501', null, 'a list code cannot change');
select throws_ok(
  $$delete from public.vocab where list = 'person_kind' and code = 'visitor'$$,
  '42501', null, 'a list entry cannot be deleted');
select lives_ok(
  $$update public.vocab set label = 'Lab team', active = false where list = 'person_kind' and code = 'lab_member'$$,
  'its label can change and it can be retired');

-- ---------------------------------------------------------------------------
-- Who reads the history. That of people, roles and the admin role: see people_details.test.sql.
-- ---------------------------------------------------------------------------
select public.zz_as(3);
select ok((select count(*) from public.audit_log where app = 'people') > 0, 'a People viewer reads the history of the lists');
select is((select count(*)::int from public.audit_log where app is distinct from 'people'), 0, '... and no other app''s');
reset role;
delete from public.app_roles;
set local role authenticated;
select is((select count(*)::int from public.audit_log), 0, 'someone with no role reads no history');
set local role anon;
select throws_ok($$select public.approve_changes('{}')$$, '42501', null, 'anonymous visitors cannot approve');
select throws_ok($$select public.deny_changes('{}')$$, '42501', null, '... or deny');

select * from finish();
rollback;
