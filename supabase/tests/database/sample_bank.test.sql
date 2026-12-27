-- Tests for 20261226150000_sample_bank_app.sql: codes, status and freezer worked out from
-- events, who may do what, what waits for approval, parcels and undoing. Made-up data only.
-- Run by CI with `supabase test db`; everything is rolled back at the end.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, raw_user_meta_data, aud, role) values
  ('00000000-0000-4000-b000-000000000001', 'admin@example.org',  '{"full_name":"Test Admin"}',         'authenticated', 'authenticated'),
  ('00000000-0000-4000-b000-000000000002', 'contr@example.org',  '{"full_name":"Bank Contributor"}',   'authenticated', 'authenticated'),
  ('00000000-0000-4000-b000-000000000003', 'viewer@example.org', '{"full_name":"Bank Viewer"}',        'authenticated', 'authenticated'),
  ('00000000-0000-4000-b000-000000000004', 'editor@example.org', '{"full_name":"Bank Editor"}',        'authenticated', 'authenticated'),
  ('00000000-0000-4000-b000-000000000005', 'other@example.org',  '{"full_name":"Sites Contributor"}',  'authenticated', 'authenticated'),
  ('00000000-0000-4000-b000-000000000006', 'norole@example.org', '{"full_name":"No Role"}',            'authenticated', 'authenticated'),
  ('00000000-0000-4000-b000-000000000007', 'contr2@example.org', '{"full_name":"Second Contributor"}', 'authenticated', 'authenticated');
insert into public.hub_admin (person_id) select id from public.people where email = 'admin@example.org';
insert into public.app_roles (person_id, app, role)
  select p.id, r.app, r.role from public.people p
  join (values ('contr@example.org', 'sample-bank', 'contributor'), ('contr2@example.org', 'sample-bank', 'contributor'),
               ('viewer@example.org', 'sample-bank', 'viewer'),     ('editor@example.org', 'sample-bank', 'editor'),
               ('other@example.org', 'sites', 'contributor'),       ('editor@example.org', 'sites', 'editor')) as r (email, app, role)
    on r.email = p.email;
insert into public.sites (project_id, region, number, name, country)
  select p.id, 'AF', n, 'Example ' || n, 'Kenya' from public.projects p, generate_series(1, 3) n where p.code = 'GAPS';
insert into public.sites (project_id, region, number, name, country)
  select p.id, 'WE', 1, 'Example City', 'Spain' from public.projects p where p.code = 'GAPS-MC';

create function public.zz_as(n int) returns text language sql as
$$ select set_config('request.jwt.claims', format('{"sub":"00000000-0000-4000-b000-%s","role":"authenticated"}', lpad(n::text, 12, '0')), true) $$;
create function public.zz_project(c text) returns uuid language sql as $$ select id from public.projects where code = c $$;
create function public.zz_site(c text) returns uuid language sql as $$ select id from public.sites where site_code = c $$;
create function public.zz_id(c text) returns uuid language sql as $$ select id from public.samples where sample_code = c $$;
create function public.zz_pending(t text) returns bigint[] language sql as
$$ select array_agg(id order by id) from public.audit_log where review_status = 'needs_review' and table_name = t $$;
create function public.zz_add(s text, k text, q int, r text default null, m text default 'PUF') returns void language sql as
$$ insert into public.samples (project_id, site_id, kind, year, quarter, sampler, replicate)
   select project_id, id, k, 2026, q, m, r from public.sites where site_code = s $$;
create function public.zz_event(c text, e text, p text default null, r text default null, d text default null) returns void language sql as
$$ insert into public.sample_events (sample_id, event, happened_on, place, reason, detail) values (public.zz_id(c), e, '2026-07-20', p, r, d) $$;
create function public.zz_status(c text) returns text language sql as
$$ select concat_ws('/', status, place, received_on) from public.sample_status where sample_code = c $$;
create function public.zz_item(c text, extra jsonb) returns jsonb language sql as
$$ select jsonb_build_object('id', id, 'updated_at', updated_at) || extra from public.samples where sample_code = c $$;
grant execute on function public.zz_as(int), public.zz_project(text), public.zz_site(text), public.zz_id(text), public.zz_pending(text),
  public.zz_add(text, text, int, text, text), public.zz_event(text, text, text, text, text), public.zz_status(text), public.zz_item(text, jsonb) to authenticated;

select is((select count(*)::int from public.vocab where list = 'storage_place'), 12, 'freezers to start with');
select is((select count(*)::int from public.vocab where list = 'not_received_reason'), 5, 'reasons to start with');

set local role authenticated;

-- ---------------------------------------------------------------------------
-- Codes.
-- ---------------------------------------------------------------------------
select public.zz_as(4);
select lives_ok($$select public.zz_add('GAPS_AF01', 'sample', 2)$$, 'an editor adds a sample');
select is((select sample_code from public.samples), 'GAPS_AF01_Q2_2026_PUF', '... whose code is built');
select ok(not (select needs_review from public.samples), '... and which is not pending');
select lives_ok($$select public.zz_add('GAPS_AF01', 'field_blank', 2)$$, 'a field blank');
select ok(public.zz_id('GAPS_FB_AF01_Q2_2026_PUF') is not null, '... has its own code');
select throws_ok($$select public.zz_add('GAPS_AF01', 'sample', 2)$$, '23505', null, 'the same sample cannot be added twice');
select throws_ok($$select public.zz_add('GAPS_AF01', 'sample', 2, 'A')$$, '23505', null, '... or as A, which is the same place');
select lives_ok($$select public.zz_add('GAPS_AF01', 'sample', 2, 'B')$$, '... but B is a second one');
select ok(public.zz_id('GAPS_AF01_Q2_2026_PUF_B') is not null, '... with the letter in its code');
select lives_ok($$update public.samples set replicate = 'A' where sample_code = 'GAPS_AF01_Q2_2026_PUF'$$, 'the first one can become A by hand');
select ok(public.zz_id('GAPS_AF01_Q2_2026_PUF_A') is not null, '... and its code follows');
update public.samples set replicate = null where sample_code = 'GAPS_AF01_Q2_2026_PUF_A';
select throws_ok($$select public.zz_add('GAPS_AF01', 'sample', 2, 'b')$$, '23514', null, 'letters are capitals');
select throws_ok($$select public.zz_add('GAPS_AF01', 'sample', 5)$$, '23514', null, 'there are four quarters');
select throws_ok($$select public.zz_add('GAPS_AF01', 'other', 1)$$, '23514', null, 'three kinds');
select throws_ok($$select public.zz_add('GAPS_AF01', 'sample', 1, null, 'XYZ')$$, '23514', null, 'the sampler must be in the list');
select lives_ok($$select public.zz_add('GAPS_AF01', 'sample', 2, null, 'PUFmetal')$$, 'another sampler in the same quarter');
select throws_ok($$insert into public.samples (project_id, site_id, year, quarter, sampler)
  values (public.zz_project('GAPS-MC'), public.zz_site('GAPS_AF01'), 2026, 1, 'PUF')$$, '23514', null, 'a site belongs to one network');
select throws_ok($$insert into public.samples (project_id, year, quarter, sampler) values (public.zz_project('GAPS'), 2026, 1, 'PUF')$$,
  '23514', null, 'a sample needs a site');
select lives_ok($$insert into public.samples (project_id, kind, year, extraction_date, sampler)
  values (public.zz_project('GAPS'), 'lab_blank', 1999, '2024-09-13', 'PUF')$$, 'a lab blank has a day of extraction instead');
select is((select year from public.samples where sample_code = 'GAPS_LB_20240913_PUF'), 2024, '... which gives its code and year');
select throws_ok($$insert into public.samples (project_id, kind, year, extraction_date, sampler, replicate)
  values (public.zz_project('GAPS'), 'lab_blank', 2024, '2024-09-13', 'PUF', 'A')$$, '23505', null, '... one per day, or with letters');
select lives_ok($$update public.samples set sample_code = 'typed', deployed_on = '2026-04-01' where sample_code = 'GAPS_AF01_Q2_2026_PUF'$$, 'a code cannot be typed');
select ok(public.zz_id('GAPS_AF01_Q2_2026_PUF') is not null, '... it stays as built');

-- The code of a site with samples is fixed, by its own editors too.
select throws_ok($$update public.sites set number = 91 where site_code = 'GAPS_AF01'$$, '42501', null, 'the code of a site with samples cannot change');
select lives_ok($$update public.sites set name = 'Renamed' where site_code = 'GAPS_AF01'$$, '... its name can');
select lives_ok($$update public.sites set number = 93 where site_code = 'GAPS_AF03'$$, '... and so can the code of one without samples');

-- ---------------------------------------------------------------------------
-- Status and freezer follow from events.
-- ---------------------------------------------------------------------------
select is(public.zz_status('GAPS_AF01_Q2_2026_PUF'), 'planned', 'nothing happened yet');
select public.zz_event('GAPS_AF01_Q2_2026_PUF', 'sent');
select is(public.zz_status('GAPS_AF01_Q2_2026_PUF'), 'sent', 'sent to the site');
select public.zz_event('GAPS_AF01_Q2_2026_PUF', 'not_received', null, 'not_in_parcel', 'Contact will look');
select is((select concat_ws('/', status, status_reason, status_detail, received_on) from public.sample_status where sample_code = 'GAPS_AF01_Q2_2026_PUF'),
  'not_received/not_in_parcel/Contact will look', 'not received, and why');
select public.zz_event('GAPS_AF01_Q2_2026_PUF', 'received', '22');
select is(public.zz_status('GAPS_AF01_Q2_2026_PUF'), 'received/22/2026-07-20', 'it came after all');
select public.zz_event('GAPS_AF01_Q2_2026_PUF', 'portion_taken', null, null, 'Metals, one sixth');
select is(public.zz_status('GAPS_AF01_Q2_2026_PUF'), 'received/22/2026-07-20', 'taking a portion changes nothing');
select public.zz_event('GAPS_AF01_Q2_2026_PUF', 'moved', '24');
select is(public.zz_status('GAPS_AF01_Q2_2026_PUF'), 'received/24/2026-07-20', 'moving changes the freezer');
select public.zz_event('GAPS_AF01_Q2_2026_PUF', 'archived');
select is(public.zz_status('GAPS_AF01_Q2_2026_PUF'), 'archived/24/2026-07-20', 'archived where it was');
select public.zz_event('GAPS_AF01_Q2_2026_PUF', 'extracted');
select is(public.zz_status('GAPS_AF01_Q2_2026_PUF'), 'extracted/2026-07-20', 'extracted: no longer in a freezer');
update public.sample_events set removed = true where event = 'extracted';
select is(public.zz_status('GAPS_AF01_Q2_2026_PUF'), 'archived/24/2026-07-20', '... unless that is taken back');
select throws_ok($$select public.zz_event('GAPS_AF01_Q2_2026_PUF', 'moved')$$, '23514', null, 'moving needs a freezer');
select throws_ok($$select public.zz_event('GAPS_AF01_Q2_2026_PUF', 'moved', '99')$$, '23514', null, '... from the list');
select throws_ok($$select public.zz_event('GAPS_AF01_Q2_2026_PUF', 'extracted', '22')$$, '23514', null, 'extracting does not');
select throws_ok($$select public.zz_event('GAPS_AF01_Q2_2026_PUF', 'sent', null, 'not_deployed')$$, '23514', null, 'only a missing sample has a reason');
select throws_ok($$select public.zz_event('GAPS_AF01_Q2_2026_PUF', 'burnt')$$, '23514', null, 'events are a fixed set');
select throws_ok($$update public.sample_events set event = 'shipped' where event = 'archived'$$, '42501', null, 'an event stays what it is');
select is((select count(distinct person_id)::int from public.sample_events), 1, 'who did it is filled in');

-- ---------------------------------------------------------------------------
-- A contributor: routine work is free.
-- ---------------------------------------------------------------------------
select public.zz_add('GAPS_AF02', 'field_blank', 2);
select public.zz_add('GAPS_AF02', 'sample', 2);
select public.zz_add('GAPS_AF02', 'sample', 3);
select public.zz_event('GAPS_AF02_Q2_2026_PUF', 'sent');
select public.zz_event('GAPS_AF02_Q3_2026_PUF', 'sent');

select public.zz_as(2);
select lives_ok($$select public.zz_event('GAPS_FB_AF02_Q2_2026_PUF', 'sent')$$, 'a contributor records an event');
select lives_ok($$update public.samples set deployed_on = '2026-04-02', deployed_time = '09:15' where sample_code = 'GAPS_AF02_Q2_2026_PUF'$$, '... fills in what was blank');
select lives_ok($$update public.samples set deployed_on = '2026-04-03' where sample_code = 'GAPS_AF02_Q2_2026_PUF'$$, '... corrects their own typing');
select lives_ok($$update public.samples set notes = 'Example comment' where sample_code = 'GAPS_AF01_Q2_2026_PUF'$$, '... comments');
select lives_ok($$update public.sample_events set removed = true where created_by = private.current_person_id()$$, '... and takes back what they recorded');
select is(public.zz_pending('samples'), null, 'none of it waits for approval');
select is(public.zz_pending('sample_events'), null, '... events neither');
select is((select count(*)::int from public.sample_status where needs_review or event_needs_review), 0, '... and nothing is marked');

-- What does wait.
select lives_ok($$select public.zz_add('GAPS_AF02', 'sample', 4)$$, 'a contributor adds a sample');
select ok((select needs_review from public.samples where sample_code = 'GAPS_AF02_Q4_2026_PUF'), '... which is pending');
update public.samples set quarter = 1 where sample_code = 'GAPS_AF02_Q4_2026_PUF';
select is(cardinality(public.zz_pending('samples')), 2, '... and so are changes to it');
update public.samples set deployed_on = '2026-04-09' where sample_code = 'GAPS_AF01_Q2_2026_PUF';
select ok((select needs_review from public.samples where sample_code = 'GAPS_AF01_Q2_2026_PUF'), 'changing a date somebody else recorded waits');
update public.sample_events set happened_on = '2026-07-21' where event = 'archived';
select ok((select event_needs_review from public.sample_status where sample_code = 'GAPS_AF01_Q2_2026_PUF'), '... and so does changing their event');
update public.samples set needs_review = false;
select is((select count(*)::int from public.samples where needs_review), 2, 'nobody can clear that by hand');
select throws_ok($$select public.approve_changes(public.zz_pending('samples'))$$, '42501', null, 'a contributor cannot approve');
delete from public.samples where sample_code like 'GAPS_AF01%';
select ok(public.zz_id('GAPS_AF01_Q2_2026_PUF') is not null, '... or delete what others added');

select public.zz_as(7);
update public.samples set deployed_on = '2026-04-04' where sample_code = 'GAPS_AF02_Q2_2026_PUF';
select ok((select needs_review from public.samples where sample_code = 'GAPS_AF02_Q2_2026_PUF'), 'a date typed by another contributor waits too');

select public.zz_as(4);
select is(public.deny_changes(public.zz_pending('sample_events')), 1, 'an editor denies the change to the event');
select is((select happened_on from public.sample_events where event = 'archived'), '2026-07-20'::date, '... which goes back');
select is(public.deny_changes((select array_agg(id) from public.audit_log where review_status = 'needs_review' and table_name = 'samples'
  and record_id = public.zz_id('GAPS_AF01_Q2_2026_PUF'))), 1, '... and the date');
select is((select deployed_on from public.samples where sample_code = 'GAPS_AF01_Q2_2026_PUF'), '2026-04-01'::date, '... which goes back too');
select is(public.approve_changes(public.zz_pending('samples')), 3, 'the rest is approved');
select is((select count(*)::int from public.samples where needs_review), 0, '... and nothing is left pending');

-- Own typing counts for a day only.
reset role;
alter table public.audit_log disable trigger user;
update public.audit_log set changed_at = now() - interval '2 days' where table_name = 'samples';
alter table public.audit_log enable trigger user;
alter table public.sample_events disable trigger user;
update public.sample_events set created_at = now() - interval '2 days', removed = false where sample_id = public.zz_id('GAPS_FB_AF02_Q2_2026_PUF');
alter table public.sample_events enable trigger user;
set local role authenticated;
select public.zz_as(2);
update public.samples set quarter = 4 where sample_code = 'GAPS_AF02_Q1_2026_PUF';
select ok((select needs_review from public.samples where sample_code = 'GAPS_AF02_Q4_2026_PUF'), 'after a day, one''s own values wait as well');
update public.sample_events set removed = true where sample_id = public.zz_id('GAPS_FB_AF02_Q2_2026_PUF');
select ok((select event_needs_review from public.sample_status where sample_code = 'GAPS_FB_AF02_Q2_2026_PUF'), '... and one''s own events');
select public.zz_as(4);
select is(public.approve_changes(public.zz_pending('samples') || public.zz_pending('sample_events')), 2, 'an editor approves both');

-- ---------------------------------------------------------------------------
-- A parcel, and undoing.
-- ---------------------------------------------------------------------------
select public.zz_as(2);
-- What it returns is kept in a setting, for undoing it below.
select lives_ok($$select set_config('zz.done', public.save_parcel(jsonb_build_array(
    public.zz_item('GAPS_FB_AF02_Q2_2026_PUF', '{"event":"received","place":"23","deployed_on":"2026-04-02","deployed_time":"09:00","retrieved_on":"2026-04-02","notes":"Fine"}'),
    public.zz_item('GAPS_AF02_Q3_2026_PUF', '{"event":"not_received","reason":"lost_at_site","detail":"Storm"}'),
    jsonb_build_object('project_id', public.zz_project('GAPS'), 'site_id', public.zz_site('GAPS_AF02'), 'kind', 'sample', 'year', 2026, 'quarter', 2,
      'sampler', 'PUF', 'replicate', 'B', 'event', 'received', 'place', '23', 'deployed_on', '2026-04-02')), '2026-10-05')::text, true)$$, 'a contributor saves a parcel');
select is(public.zz_status('GAPS_FB_AF02_Q2_2026_PUF'), 'received/23/2026-10-05', 'what came is in its freezer');
select is((select concat_ws(' ', deployed_on, deployed_time, retrieved_on, notes) from public.samples where sample_code = 'GAPS_FB_AF02_Q2_2026_PUF'),
  '2026-04-02 09:00:00 2026-04-02 Fine', '... with its dates');
select is(public.zz_status('GAPS_AF02_Q3_2026_PUF'), 'not_received', 'what did not come is marked');
select ok((select needs_review from public.samples where sample_code = 'GAPS_AF02_Q2_2026_PUF_B'), 'the unexpected one waits for approval');
select is((select count(*)::int from public.samples where needs_review), 1, '... and only that one');
select is(jsonb_array_length(current_setting('zz.done')::jsonb -> 'added') || '/' || jsonb_array_length(current_setting('zz.done')::jsonb -> 'events'), '1/3', 'it says what was added');

select throws_ok($$select public.save_parcel(jsonb_build_array(public.zz_item('GAPS_FB_AF02_Q2_2026_PUF', '{"event":"received"}')), '2026-10-06')$$,
  'HH410', null, 'a sample that is here already is not received twice');
select throws_ok($$select public.save_parcel(jsonb_build_array(public.zz_item('GAPS_AF02_Q3_2026_PUF', '{"event":"received","updated_at":"2026-01-01T00:00:00Z"}')), '2026-10-06')$$,
  'HH410', null, '... and neither is one that changed meanwhile');
select throws_ok($$select public.save_parcel(jsonb_build_array(
    public.zz_item('GAPS_AF02_Q2_2026_PUF', '{"event":"received","place":"22"}'), public.zz_item('GAPS_AF02_Q3_2026_PUF', '{"event":"received","place":"nowhere"}')), '2026-10-06')$$,
  '23514', null, 'if one of them fails');
select is(public.zz_status('GAPS_AF02_Q2_2026_PUF'), 'sent', '... none is saved');

select lives_ok($$select public.take_back(
    (select array_agg(x::uuid) from jsonb_array_elements_text(current_setting('zz.done')::jsonb -> 'events') x),
    jsonb_build_array(jsonb_build_object('id', public.zz_id('GAPS_FB_AF02_Q2_2026_PUF'), 'deployed_on', null, 'deployed_time', null, 'retrieved_on', null, 'notes', null)),
    (select array_agg(x::uuid) from jsonb_array_elements_text(current_setting('zz.done')::jsonb -> 'added') x))$$, 'the parcel is undone');
select is(public.zz_status('GAPS_FB_AF02_Q2_2026_PUF'), 'planned', '... the status is as before');
select is((select concat_ws(' ', deployed_on, retrieved_on, notes) from public.samples where sample_code = 'GAPS_FB_AF02_Q2_2026_PUF'), '', '... and so are the dates');
select is(public.zz_id('GAPS_AF02_Q2_2026_PUF_B'), null, '... and what was added is gone');
select is(coalesce(public.zz_pending('samples'), '{}') || coalesce(public.zz_pending('sample_events'), '{}'), '{}'::bigint[], '... with nothing left waiting');

-- Samples added by mistake can be removed by the same person, unless they are in use.
select public.zz_add('GAPS_AF02', 'sample', 1);
select public.zz_as(7);
select throws_ok($$select public.take_back('{}', '[]', array[public.zz_id('GAPS_AF02_Q1_2026_PUF')])$$, '42501', null, 'not by somebody else');
select public.zz_event('GAPS_AF02_Q1_2026_PUF', 'received', '22');
select public.zz_as(2);
select throws_ok($$select public.take_back('{}', '[]', array[public.zz_id('GAPS_AF02_Q1_2026_PUF')])$$, '42501', null, '... and not once somebody else worked with it');
select ok(public.zz_id('GAPS_AF02_Q1_2026_PUF') is not null, '... so it is still there');
select public.zz_as(4);
select is(public.deny_changes(public.zz_pending('samples')), 1, 'an editor denies the new sample');
select is((select count(*)::int from public.sample_events where event = 'received' and place = '22' and happened_on = '2026-07-20' and created_by <> private.current_person_id()), 0,
  '... and what happened to it goes with it');

-- ---------------------------------------------------------------------------
-- Y instead of N, and the other way round.
-- ---------------------------------------------------------------------------
create temp table zz_answer (j jsonb);
select public.zz_as(4);
select public.zz_add('GAPS_AF93', 'sample', 3);
select public.zz_event('GAPS_AF93_Q3_2026_PUF', 'sent');
select public.zz_event('GAPS_AF93_Q3_2026_PUF', 'received', '22');
select public.zz_event('GAPS_AF93_Q3_2026_PUF', 'moved', '23');
select lives_ok($$insert into zz_answer select public.change_answer(public.zz_id('GAPS_AF93_Q3_2026_PUF'), 'received', 'not_received', '2026-07-21', null, null, 'lost_at_site', 'Seen by the contact')$$,
  'a sample marked as received by mistake becomes not received');
select is(public.zz_status('GAPS_AF93_Q3_2026_PUF'), 'not_received', '... with no freezer or arrival left');
select is((select concat_ws('/', status_reason, status_detail) from public.sample_status where sample_code = 'GAPS_AF93_Q3_2026_PUF'), 'lost_at_site/Seen by the contact', '... and the reason');
select is((select count(*)::int from public.sample_events where sample_id = public.zz_id('GAPS_AF93_Q3_2026_PUF') and removed), 1, '... and the arrival is taken back, not deleted');
select throws_ok($$select public.change_answer(public.zz_id('GAPS_AF93_Q3_2026_PUF'), 'received', 'not_received')$$, 'HH410', null, 'an old screen cannot change it again');
select is(public.change_answer(public.zz_id('GAPS_AF93_Q3_2026_PUF'), 'not_received', 'received', '2026-07-22', null, '24', p_again => true) ->> 'again', 'true', 'Y again brings the arrival back');
select is(public.zz_status('GAPS_AF93_Q3_2026_PUF'), 'received/23/2026-07-20', '... with its own day and freezer');
truncate zz_answer;
insert into zz_answer select public.change_answer(public.zz_id('GAPS_AF93_Q3_2026_PUF'), 'received', 'not_received', '2026-07-21');
select lives_ok($$select public.take_back(array[(select (j ->> 'added')::uuid from zz_answer)], '[]', '{}', array[(select (j ->> 'removed')::uuid from zz_answer)])$$, 'it can be undone');
select is(public.zz_status('GAPS_AF93_Q3_2026_PUF'), 'received/23/2026-07-20', '... and all is as before');
select lives_ok($$select public.change_answer(public.zz_id('GAPS_AF93_Q3_2026_PUF'), 'received')$$, 'an answer can be cleared');
select is(public.zz_status('GAPS_AF93_Q3_2026_PUF'), 'sent', '... which leaves it at the site, in no freezer');
select throws_ok($$select public.change_answer(public.zz_id('GAPS_AF93_Q3_2026_PUF'), 'sent', 'received')$$, '22023', null, 'only answers are changed this way');
select throws_ok($$select public.change_answer(public.zz_id('GAPS_AF93_Q3_2026_PUF'), 'received', 'received')$$, '22023', null, '... to another one');
select public.zz_event('GAPS_AF93_Q3_2026_PUF', 'not_received', null, 'lost_in_transit');
select isnt(public.change_answer(public.zz_id('GAPS_AF93_Q3_2026_PUF'), 'not_received', 'received', '2026-07-22', null, '24') ->> 'removed', null, 'an own "not received" of today was a mistake, and is replaced');
select is(public.zz_status('GAPS_AF93_Q3_2026_PUF'), 'received/24/2026-07-22', '... by the arrival');
select public.change_answer(public.zz_id('GAPS_AF93_Q3_2026_PUF'), 'received', 'not_received', '2026-07-23');
select public.zz_as(2);
select is(public.change_answer(public.zz_id('GAPS_AF93_Q3_2026_PUF'), 'not_received', 'received', '2026-07-24', null, '22', p_again => false) ->> 'removed', null, 'one by somebody else stays in the history when it came after all');
select is(public.zz_status('GAPS_AF93_Q3_2026_PUF'), 'received/22/2026-07-24', '... and the sample is here');
select ok(not (select event_needs_review from public.sample_status where sample_code = 'GAPS_AF93_Q3_2026_PUF'), '... with nothing waiting');
select public.zz_event('GAPS_AF93_Q3_2026_PUF', 'extracted');
select throws_ok($$select public.change_answer(public.zz_id('GAPS_AF93_Q3_2026_PUF'), 'received', 'not_received')$$, 'HH410', null, 'not once it was extracted');
select public.zz_as(4);
select public.zz_add('GAPS_AF93', 'sample', 4);
select public.zz_event('GAPS_AF93_Q4_2026_PUF', 'received', '22');
select public.zz_as(3);
select throws_ok($$select public.change_answer(public.zz_id('GAPS_AF93_Q4_2026_PUF'), 'received')$$, 'HH410', null, 'a viewer changes no answers');
select public.zz_as(2);
select lives_ok($$select public.change_answer(public.zz_id('GAPS_AF93_Q4_2026_PUF'), 'received', 'not_received')$$, 'a contributor changes what an editor recorded');
select ok((select event_needs_review from public.sample_status where sample_code = 'GAPS_AF93_Q4_2026_PUF'), '... which waits for approval');

-- ---------------------------------------------------------------------------
-- Everyone else.
-- ---------------------------------------------------------------------------
select public.zz_as(3);
select ok((select count(*) from public.sample_status) > 0, 'a viewer sees the samples');
select ok((select count(*) from public.sample_events) > 0, '... and their events');
select throws_ok($$select public.zz_add('GAPS_AF02', 'sample', 1)$$, '42501', null, 'a viewer cannot add');
select throws_ok($$select public.zz_event('GAPS_AF02_Q2_2026_PUF', 'received', '22')$$, '42501', null, '... or record');
select throws_ok($$select public.save_parcel(jsonb_build_array(public.zz_item('GAPS_AF02_Q2_2026_PUF', '{"event":"received"}')), '2026-10-06')$$,
  'HH410', null, '... or save a parcel');
select public.zz_as(5);
select throws_ok($$select public.zz_add('GAPS_AF02', 'sample', 1)$$, '42501', null, 'other apps'' contributors cannot add samples');
select lives_ok($$update public.sites set name = 'Changed' where site_code = 'GAPS_AF02'$$, 'they work in their own app');
select ok((select needs_review from public.sites where site_code = 'GAPS_AF02'), '... where every change is still pending');
select public.zz_as(6);
select is((select count(*)::int from public.sample_status) + (select count(*)::int from public.samples) + (select count(*)::int from public.sample_events), 0,
  'a login without roles sees nothing');
select public.zz_as(1);
delete from public.samples where sample_code = 'GAPS_LB_20240913_PUF';
select is(public.zz_id('GAPS_LB_20240913_PUF'), null, 'the admin can delete');

reset role;
set local role anon;
select throws_ok('select * from public.samples', '42501', null, 'visitors cannot read samples');
select throws_ok('select * from public.sample_events', '42501', null, '... or events');
select throws_ok('select * from public.sample_status', '42501', null, '... or their status');
select throws_ok('select public.save_parcel(''[]'', null)', '42501', null, '... or save anything');
select throws_ok('select public.take_back()', '42501', null, '... or undo');
select throws_ok('select public.change_answer(null, null)', '42501', null, '... or change an answer');
reset role;

select * from finish();
rollback;
