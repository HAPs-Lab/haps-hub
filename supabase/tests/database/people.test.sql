-- Tests for the People app migration (20261216200000_people_app.sql):
-- the admin cannot lock themself out, admin_logins() is for the admin only,
-- and the admin can link logins, delete mistaken entries and hand over the role.
-- Run by CI with `supabase test db`; everything is rolled back at the end.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

-- ---------------------------------------------------------------------------
-- Setup (as the database owner): made-up example logins.
-- ---------------------------------------------------------------------------
insert into auth.users (id, email, raw_user_meta_data, aud, role) values
  ('00000000-0000-4000-b000-000000000001', 'admin@example.org',  '{"full_name":"Test Admin"}',    'authenticated', 'authenticated'),
  ('00000000-0000-4000-b000-000000000002', 'peoed@example.org',  '{"full_name":"People Editor"}', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-b000-000000000003', 'spare@example.org',  '{"full_name":"Spare Login"}',   'authenticated', 'authenticated');

insert into public.hub_admin (person_id)
  select id from public.people where email = 'admin@example.org';
insert into public.app_roles (person_id, app, role)
  select id, 'people', 'editor' from public.people where email = 'peoed@example.org';

select has_function('public', 'admin_logins', array[]::text[], 'admin_logins() exists');
select ok(not has_function_privilege('anon', 'public.admin_logins()', 'execute'), 'anon cannot call admin_logins');

-- ---------------------------------------------------------------------------
-- People editor: no access to logins, cannot touch the admin's record.
-- ---------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-b000-000000000002","role":"authenticated"}', true);

select throws_ok('select * from public.admin_logins()', '42501', null, 'people editor cannot list logins');
select throws_ok(
  $$update public.people set full_name = 'Renamed' where email = 'admin@example.org'$$,
  '42501', null, 'people editor cannot change the admin''s record');
select lives_ok(
  $$insert into public.people (full_name, initials, kind) values ('Field Operator', 'FO', 'site_contact')$$,
  'people editor adds a person without a login');
select lives_ok(
  $$update public.people set active = false where initials = 'FO'$$,
  'people editor marks a person as left');
select ok(not (select active from public.people where initials = 'FO'), '... and it is saved');

-- ---------------------------------------------------------------------------
-- Admin: fixes their own record but cannot lock themself out.
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-b000-000000000001","role":"authenticated"}', true);

select lives_ok(
  $$update public.people set full_name = 'Admin Full Name', initials = 'AF' where email = 'admin@example.org'$$,
  'admin fixes their own name and initials');
select is(public.my_access() -> 'person' ->> 'initials', 'AF', 'my_access shows the new initials');
select throws_ok(
  $$update public.people set active = false where email = 'admin@example.org'$$,
  '42501', null, 'admin cannot mark themself as left');
select throws_ok(
  $$update public.people set user_id = null where email = 'admin@example.org'$$,
  '42501', null, 'admin cannot unlink their own login');
select throws_ok(
  $$delete from public.people where email = 'admin@example.org'$$,
  '23503', null, 'the admin''s record cannot be deleted');
select is(public.my_access() ->> 'is_admin', 'true', 'admin is still admin');

-- Initials stay unique.
select throws_ok(
  $$update public.people set initials = 'AF' where email = 'peoed@example.org'$$,
  '23505', null, 'initials already used are refused');

-- Logins.
select is((select count(*)::int from public.admin_logins()), 3, 'admin lists every login');
select is(
  (select person_name from public.admin_logins() where email = 'admin@example.org'),
  'Admin Full Name', 'each login shows the person it is linked to');

-- Unlink a login from one person and link it to another.
select lives_ok(
  $$update public.people set user_id = null where email = 'spare@example.org'$$,
  'admin unlinks a login');
select ok(
  (select person_id is null from public.admin_logins() where email = 'spare@example.org'),
  '... and the login shows as not linked');
select lives_ok(
  $$update public.people set user_id = '00000000-0000-4000-b000-000000000003' where initials = 'FO'$$,
  'admin links the login to another person');
select is(
  (select person_name from public.admin_logins() where email = 'spare@example.org'),
  'Field Operator', '... and the login shows the new person');

-- Delete: a mistaken entry goes; a person other records point to stays.
select lives_ok($$insert into public.people (full_name, kind) values ('Typo Person', 'visitor')$$, 'admin adds a mistaken entry');
select lives_ok($$delete from public.people where full_name = 'Typo Person'$$, 'admin deletes the mistaken entry');
select throws_ok(
  $$delete from public.people where email = 'peoed@example.org'$$,
  '23503', null, 'a person who created records cannot be deleted');

-- Hand over the admin role.
select throws_ok(
  $$update public.hub_admin set person_id = (select id from public.people where full_name = 'Field Operator')$$,
  '23514', null, 'the admin role cannot go to a person marked as left');
select lives_ok(
  $$update public.hub_admin set person_id = (select id from public.people where email = 'peoed@example.org')$$,
  'admin hands over the role');
select is(public.my_access() ->> 'is_admin', 'false', 'the former admin is no longer admin');
select throws_ok('select * from public.admin_logins()', '42501', null, 'the former admin cannot list logins');

-- The new admin can now mark the former admin as left.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-b000-000000000002","role":"authenticated"}', true);
select is(public.my_access() ->> 'is_admin', 'true', 'the new admin is admin');
select lives_ok(
  $$update public.people set active = false where email = 'admin@example.org'$$,
  'the new admin marks the former admin as left');
select throws_ok(
  $$update public.people set active = false where email = 'peoed@example.org'$$,
  '42501', null, 'the new admin cannot mark themself as left either');

select * from finish();
rollback;
