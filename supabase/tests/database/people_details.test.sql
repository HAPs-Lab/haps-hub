-- Tests for 20261227180000_people_details.sql: who sees and changes what about people.
-- Made-up data only. Run by CI with `supabase test db`; everything is rolled back at the end.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into public.people (full_name, email, kind) values ('Lab Member', 'member@example.org', 'lab_member');
insert into auth.users (id, email, raw_user_meta_data, aud, role) values
  ('00000000-0000-4000-b000-000000000001', 'admin@example.org',  '{"full_name":"Test Admin"}',        'authenticated', 'authenticated'),
  ('00000000-0000-4000-b000-000000000002', 'peoed@example.org',  '{"full_name":"People Editor"}',     'authenticated', 'authenticated'),
  ('00000000-0000-4000-b000-000000000003', 'peovw@example.org',  '{"full_name":"People Viewer"}',     'authenticated', 'authenticated'),
  ('00000000-0000-4000-b000-000000000004', 'siteed@example.org', '{"full_name":"Sites Editor"}',      'authenticated', 'authenticated'),
  ('00000000-0000-4000-b000-000000000005', 'siteco@example.org', '{"full_name":"Sites Contributor"}', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-b000-000000000006', 'bankvw@example.org', '{"full_name":"Bank Viewer"}',       'authenticated', 'authenticated'),
  ('00000000-0000-4000-b000-000000000007', 'calvw@example.org',  '{"full_name":"Calendar Viewer"}',   'authenticated', 'authenticated'),
  ('00000000-0000-4000-b000-000000000008', 'norole@example.org', '{"full_name":"No Role"}',           'authenticated', 'authenticated'),
  ('00000000-0000-4000-b000-000000000009', 'member@example.org', '{"full_name":"Ignored"}',           'authenticated', 'authenticated');
insert into public.hub_admin (person_id) select id from public.people where email = 'admin@example.org';
insert into public.app_roles (person_id, app, role)
  select p.id, r.app, r.role from public.people p
  join (values ('peoed@example.org', 'people', 'editor'), ('peovw@example.org', 'people', 'viewer'),
               ('siteed@example.org', 'sites', 'editor'), ('siteco@example.org', 'sites', 'contributor'),
               ('bankvw@example.org', 'sample-bank', 'viewer'), ('calvw@example.org', 'calendar', 'viewer')) as r (email, app, role)
    on r.email = p.email;

select is((select kind from public.people where full_name = 'No Role'), 'visitor', 'a new login that matches nobody starts as a visitor');
select is((select kind from public.people where email = 'member@example.org'), 'lab_member', 'a login that matches a person keeps their kind');
select throws_ok(
  $$insert into public.app_roles (person_id, app, role) select id, 'people', 'contributor' from public.people where full_name = 'No Role'$$,
  '23514', null, 'People has no contributors');

-- Contacts: one now, one in the past, one who never was, and a colleague.
insert into public.people (full_name, kind, phone, email, notes) values
  ('Contact Now',  'site_contact', '+1 555 0101', 'now@example.org',  'Private note'),
  ('Contact Past', 'site_contact', '+1 555 0102', 'past@example.org', null),
  ('Partner',      'partner',      '+1 555 0103', 'partner@example.org', 'Private note');
update public.people set phone = '+1 555 0100', notes = 'Private note' where user_id is not null;
insert into public.sites (project_id, region, number, name, country)
  select id, 'AF', 91, 'Example Hill', 'Ghana' from public.projects where code = 'GAPS';
insert into public.site_contacts (site_id, person_id, ended_on)
  select s.id, p.id, case when p.full_name = 'Contact Past' then date '2025-01-01' end
  from public.sites s, public.people p where p.full_name in ('Contact Now', 'Contact Past');

create function public.zz_as(n int) returns text language sql as
$$ select set_config('request.jwt.claims', format('{"sub":"00000000-0000-4000-b000-%s","role":"authenticated"}', lpad(n::text, 12, '0')), true) $$;
grant execute on function public.zz_as(int) to authenticated;
-- Names of the people whose details the signed-in person gets.
create function public.zz_seen() returns text language sql as
$$ select string_agg(p.full_name, ', ' order by p.full_name) from public.people_details() d join public.people p using (id) $$;
grant execute on function public.zz_seen() to authenticated;
create function public.zz_detail(who text) returns record language sql as
$$ select row(d.phone, d.notes, d.has_login) from public.people_details() d join public.people p using (id) where p.full_name = who $$;
grant execute on function public.zz_detail(text) to authenticated;

set local role authenticated;

-- ---------------------------------------------------------------------------
-- Who gets which details.
-- ---------------------------------------------------------------------------
select public.zz_as(1);
select is((select count(*)::int from public.people_details()), 12, 'the admin gets the details of everyone');
select is(public.zz_detail('Partner')::text, '("+1 555 0103","Private note",f)', '... with notes, and that there is no login');
select public.zz_as(2);
select is((select count(*)::int from public.people_details()), 12, 'a People editor too');
select is(public.zz_detail('No Role')::text, '("+1 555 0100","Private note",t)', '... with notes and logins');
select public.zz_as(3);
select is(public.zz_seen(), 'People Viewer', 'a People viewer gets only their own');
select is(public.zz_detail('People Viewer')::text, '("+1 555 0100",,)', '... without the notes about them');
select public.zz_as(6);
select is(public.zz_seen(), 'Bank Viewer, Contact Now', 'a Sample Bank viewer also gets current site contacts, not past ones');
select is(public.zz_detail('Contact Now')::text, '("+1 555 0101",,)', '... without notes or logins');
select public.zz_as(5);
select is(public.zz_seen(), 'Contact Now, Sites Contributor', 'so does a Sites contributor');
select public.zz_as(7);
select is(public.zz_seen(), 'Calendar Viewer', 'a Calendar viewer gets only their own');
select public.zz_as(8);
select is(public.zz_seen(), 'No Role', 'someone without roles too');

-- Naming a colleague as contact does not open their phone until it is approved.
select public.zz_as(5);
insert into public.site_contacts (site_id, person_id)
  select s.id, p.id from public.sites s, public.people p where p.full_name = 'Partner';
select is(public.zz_seen(), 'Contact Now, Sites Contributor', 'a contributor cannot read a phone by naming someone as contact');
select public.zz_as(4);
select is(public.approve_changes(array(select id from public.audit_log where review_status = 'needs_review' and table_name = 'site_contacts')), 1,
  'an editor approves the contact');
select public.zz_as(5);
select is(public.zz_seen(), 'Contact Now, Partner, Sites Contributor', '... and then it shows');

-- ---------------------------------------------------------------------------
-- One's own details.
-- ---------------------------------------------------------------------------
select public.zz_as(8);
select lives_ok($$select public.update_my_details('new@example.org', ' +1 555 0188 ', '')$$, 'anyone corrects their own details');
select is(public.zz_detail('No Role')::text, '("+1 555 0188",,)', '... which are saved');
select is(public.my_access() -> 'person' ->> 'phone', '+1 555 0188', '... and show in my_access');
select ok(not (select needs_review from public.people where full_name = 'No Role'), '... without approval');
select throws_ok($$select public.update_my_details('not an email', null, null)$$, '23514', null, 'an email has to look like one');
update public.people set full_name = 'Hacked' where full_name = 'No Role';
select is((select count(*)::int from public.people where full_name = 'Hacked'), 0, 'nobody changes the rest of their record');
select public.zz_as(1);
select lives_ok($$select public.update_my_details('admin@example.org', null, 'Example Lab')$$, 'the admin too');

-- ---------------------------------------------------------------------------
-- People editors change everything except who gets in.
-- ---------------------------------------------------------------------------
select public.zz_as(2);
select lives_ok($$update public.people set phone = '+1 555 0177', notes = 'x', initials = 'NR' where full_name = 'No Role'$$, 'a People editor changes a colleague');
select ok(not (select needs_review from public.people where full_name = 'No Role'), '... without approval');
select throws_ok($$update public.people set kind = 'lab_member' where full_name = 'No Role'$$, '42501', null, '... but not the kind of someone with a login');
select throws_ok($$update public.people set active = false where full_name = 'No Role'$$, '42501', null, '... or whether they are active');
select lives_ok($$update public.people set kind = 'partner', active = false where full_name = 'Contact Past'$$, 'without a login, both can change');
select public.zz_as(1);
select lives_ok($$update public.people set active = false where full_name = 'No Role'$$, 'the admin marks someone as left');
select public.zz_as(8);
select throws_ok($$select public.update_my_details(null, null, null)$$, '42501', null, 'who left cannot change their details');
select public.zz_as(2);
select throws_ok($$update public.people set active = true where full_name = 'No Role'$$, '42501', null, 'a People editor cannot let them back in');

-- ---------------------------------------------------------------------------
-- Site contacts, from Sampling Sites.
-- ---------------------------------------------------------------------------
select public.zz_as(4);
select lives_ok($$insert into public.people (full_name, kind, phone) values ('By Editor', 'site_contact', '1')$$, 'a Sites editor adds a site contact');
select ok(not (select needs_review from public.people where full_name = 'By Editor'), '... without approval');
select lives_ok($$update public.people set phone = '+1 555 0111' where full_name = 'Contact Now'$$, '... and corrects one');
select ok(not (select needs_review from public.people where full_name = 'Contact Now'), '... without approval');
select throws_ok($$update public.people set notes = 'x' where full_name = 'Contact Now'$$, '42501', null, '... but not their notes');
select throws_ok($$update public.people set kind = 'lab_member' where full_name = 'Contact Now'$$, '42501', null, '... or kind');
update public.people set phone = '0' where full_name = 'People Viewer';
select public.zz_as(2);
select is(public.zz_detail('People Viewer')::text, '("+1 555 0100","Private note",t)', '... or anyone else');
select public.zz_as(5);
select lives_ok($$update public.people set phone = '+1 555 0112' where full_name = 'Contact Now'$$, 'a Sites contributor corrects a contact');
select ok((select needs_review from public.people where full_name = 'Contact Now'), '... and it waits for approval');

-- ---------------------------------------------------------------------------
-- History and roles.
-- ---------------------------------------------------------------------------
select is((select count(*)::int from public.audit_log where table_name in ('people', 'app_roles', 'hub_admin')), 0, 'a Sites contributor reads no history of people');
select public.zz_as(3);
select is((select count(*)::int from public.audit_log where table_name in ('people', 'app_roles', 'hub_admin')), 0, '... and neither does a People viewer');
select is((select count(*)::int from public.app_roles), 1, 'a People viewer sees only their own role');
select public.zz_as(2);
select ok((select count(*) from public.audit_log where table_name = 'people') > 0, 'a People editor reads the history of people');
select is((select count(*)::int from public.app_roles), 6, '... and sees all roles');

reset role;
set local role anon;
select throws_ok('select * from public.people_details()', '42501', null, 'visitors cannot ask for details');
select throws_ok($$select public.update_my_details(null, null, null)$$, '42501', null, '... or change any');

select * from finish();
rollback;
