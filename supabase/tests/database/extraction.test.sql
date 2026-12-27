-- Tests for 20261228100000_extraction_app.sql: procedures, batches and their samples, the
-- boxes of the batch sheet (also sent twice or late by a phone), what waits for approval
-- and who may do what. Made-up data only.
-- Run by CI with `supabase test db`; everything is rolled back at the end.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, raw_user_meta_data, aud, role) values
  ('00000000-0000-4000-b000-000000000001', 'admin@example.org',   '{"full_name":"Test Admin"}',         'authenticated', 'authenticated'),
  ('00000000-0000-4000-b000-000000000002', 'contr@example.org',   '{"full_name":"First Contributor"}',  'authenticated', 'authenticated'),
  ('00000000-0000-4000-b000-000000000003', 'viewer@example.org',  '{"full_name":"Extraction Viewer"}',  'authenticated', 'authenticated'),
  ('00000000-0000-4000-b000-000000000004', 'editor@example.org',  '{"full_name":"Extraction Editor"}',  'authenticated', 'authenticated'),
  ('00000000-0000-4000-b000-000000000005', 'bank@example.org',    '{"full_name":"Bank Contributor"}',   'authenticated', 'authenticated'),
  ('00000000-0000-4000-b000-000000000006', 'norole@example.org',  '{"full_name":"No Role"}',            'authenticated', 'authenticated'),
  ('00000000-0000-4000-b000-000000000007', 'contr2@example.org',  '{"full_name":"Second Contributor"}', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-b000-000000000008', 'calendar@example.org','{"full_name":"Calendar Viewer"}',    'authenticated', 'authenticated');
insert into public.hub_admin (person_id) select id from public.people where email = 'admin@example.org';
insert into public.app_roles (person_id, app, role)
  select p.id, r.app, r.role from public.people p
  join (values ('contr@example.org', 'extraction', 'contributor'), ('contr2@example.org', 'extraction', 'contributor'),
               ('viewer@example.org', 'extraction', 'viewer'),     ('editor@example.org', 'extraction', 'editor'),
               ('bank@example.org', 'sample-bank', 'contributor'), ('calendar@example.org', 'calendar', 'viewer')) as r (email, app, role)
    on r.email = p.email;

insert into public.sites (project_id, region, number, name, country)
  select p.id, 'AF', n, 'Example ' || n, 'Kenya' from public.projects p, generate_series(1, 6) n where p.code = 'GAPS';
insert into public.samples (project_id, site_id, year, quarter, sampler)
  select project_id, id, 2026, 1, 'PUF' from public.sites;
insert into public.samples (project_id, site_id, year, quarter, sampler)
  select project_id, id, 2025, 1, 'PUF' from public.sites where site_code = 'GAPS_AF01';
insert into public.samples (project_id, site_id, year, quarter, sampler)
  select project_id, id, 2026, 1, 'SIP' from public.sites where site_code = 'GAPS_AF01';
insert into public.sample_events (sample_id, event, happened_on, place) select id, 'received', '2026-04-01', '22' from public.samples;
insert into public.standards (code, name, vials) values ('TT1', 'Recovery mix', 3), ('TT2', 'Injection mix', 1);

create function public.zz_as(n int) returns text language sql as
$$ select set_config('request.jwt.claims', format('{"sub":"00000000-0000-4000-b000-%s","role":"authenticated"}', lpad(n::text, 12, '0')), true) $$;
create function public.zz_project() returns uuid language sql as $$ select id from public.projects where code = 'GAPS' $$;
create function public.zz_s(n int) returns uuid language sql as $$ select id from public.samples where sample_code = 'GAPS_AF0' || n || '_Q1_2026_PUF' $$;
create function public.zz_std(c text) returns uuid language sql as $$ select id from public.standards where code = c $$;
create function public.zz_proc(c text) returns uuid language sql as $$ select id from public.procedures where code = c $$;
create function public.zz_pending(t text) returns bigint[] language sql as
$$ select array_agg(id order by id) from public.audit_log where review_status = 'needs_review' and table_name = t $$;
create function public.zz_steps() returns jsonb language sql as
$$ select '[{"id":"a","day":1,"part":0,"kind":"standard","confirm":true,"name":"Recovery","volume_ul":100,"role":"surrogate"},
            {"id":"b","day":1,"part":0,"kind":"ase","confirm":true,"name":"ASE run","method":"13"},
            {"id":"c","day":2,"part":1,"kind":"check","confirm":true,"name":"Vial ready"}]'::jsonb $$;
-- Batches in these tests have ids ending in their number.
create function public.zz_b(n int) returns uuid language sql as $$ select ('00000000-0000-4000-c000-' || lpad(n::text, 12, '0'))::uuid $$;
create function public.zz_start(n int, day date, samples uuid[], blanks int default 1) returns uuid language sql as
$$ select public.start_batch(public.zz_b(n), public.zz_project(), public.zz_proc('T-1'), 2026, day, samples, blanks) $$;
create function public.zz_items(n int) returns text language sql as
$$ select string_agg(position || ':' || sample_code, ' ' order by position) from public.batch_samples where batch_id = public.zz_b(n) $$;
create function public.zz_item(n int, pos int) returns uuid language sql as $$ select id from public.batch_items where batch_id = public.zz_b(n) and position = pos $$;
create function public.zz_status(s uuid) returns text language sql as
$$ select concat_ws('/', status, status_on, place) from public.sample_status where id = s $$;
-- One box of a batch: what to put in it, what was seen before, and more. Gives the answer.
create function public.zz_box(n int, pos int, step text, vals jsonb, base jsonb default null, more jsonb default '{}') returns jsonb language sql as
$$ select public.save_entries(jsonb_build_array(jsonb_build_object('entry',
     jsonb_build_object('batch_id', public.zz_b(n), 'item_id', public.zz_item(n, pos), 'step_id', step) || vals, 'base', base) || more)) -> 0 $$;
create function public.zz_done(v numeric default null) returns jsonb language sql as
$$ select jsonb_strip_nulls(jsonb_build_object('result', 'done', 'done_on', '2026-05-04', 'volume_ul', v,
     'standard_id', case when v is not null then public.zz_std('TT1') end, 'vial', case when v is not null then 2 end)) $$;
grant execute on function public.zz_as(int), public.zz_project(), public.zz_s(int), public.zz_std(text), public.zz_proc(text), public.zz_pending(text),
  public.zz_steps(), public.zz_b(int), public.zz_start(int, date, uuid[], int), public.zz_items(int), public.zz_item(int, int), public.zz_status(uuid),
  public.zz_box(int, int, text, jsonb, jsonb, jsonb), public.zz_done(numeric) to authenticated;

set local role authenticated;

-- ---------------------------------------------------------------------------
-- Procedures.
-- ---------------------------------------------------------------------------
select public.zz_as(4);
select lives_ok($$insert into public.procedures (code, title, sampler, parts, steps) values ('T-1', 'Test', 'PUF', '{Fraction 1}', public.zz_steps())$$, 'an editor adds a procedure');
select ok(not (select needs_review from public.procedures), '... which is not pending');
select throws_ok($$insert into public.procedures (code, title, sampler) values ('t-1', 'Test', 'PUF')$$, '23505', null, 'a code is there once, whatever the capitals');
select throws_ok($$insert into public.procedures (code, title, sampler) values ('T-2', 'Test', 'XYZ')$$, '23514', null, 'the sampler must be in the list');
select throws_ok($$update public.procedures set parts = '{}'$$, '23514', null, 'a step cannot be about a part that is not there');
select throws_ok($$update public.procedures set steps = steps || steps$$, '23514', null, 'ids of steps are unique');
select throws_ok($$update public.procedures set steps = '[{"id":"a","day":1,"part":0,"kind":"standard","confirm":true,"name":"X","role":"surrogate"}]'$$, '23514', null, 'a standard needs a volume');
select throws_ok($$update public.procedures set steps = '[{"id":"a","day":1,"part":0,"kind":"standard","confirm":true,"name":"X","volume_ul":5,"role":"other"}]'$$, '23514', null, '... and a use from the list');
select throws_ok($$update public.procedures set steps = '[{"id":"a","day":0,"part":0,"kind":"check","confirm":true,"name":"X"}]'$$, '23514', null, 'days start at 1');
select throws_ok($$update public.procedures set steps = '[{"id":"a","day":1,"part":0,"kind":"check","confirm":true,"name":" "}]'$$, '23514', null, 'a step needs a name');
select throws_ok($$update public.procedures set steps = '{}'$$, '23514', null, 'steps are a list');

select public.zz_as(2);
select lives_ok($$insert into public.procedures (code, title, sampler) values ('T-9', 'By a contributor', 'PUF')$$, 'a contributor adds a procedure');
select ok((select needs_review from public.procedures where code = 'T-9'), '... which waits for approval');
update public.procedures set title = 'Changed' where code = 'T-1';
select ok((select needs_review from public.procedures where code = 'T-1'), '... and so do their changes');
delete from public.procedures where code in ('T-1', 'T-9');
select is((select string_agg(code, ',') from public.procedures), 'T-1', 'they can delete the one they just added, not others');
select public.zz_as(4);
select is(public.deny_changes((select array_agg(id) from public.audit_log where review_status = 'needs_review' and record_id = public.zz_proc('T-1'))), 1, 'an editor denies the change');
select is((select title from public.procedures), 'Test', '... which goes back');

-- ---------------------------------------------------------------------------
-- Starting a batch.
-- ---------------------------------------------------------------------------
select public.zz_as(2);
select lives_ok($$select public.zz_start(1, '2026-05-04', array[public.zz_s(2), public.zz_s(1)], 2)$$, 'a contributor starts a batch, without a role in the Sample Bank');
select is(public.zz_items(1), '1:GAPS_LB_20260504_PUF_A 2:GAPS_LB_20260504_PUF_B 3:GAPS_AF02_Q1_2026_PUF 4:GAPS_AF01_Q1_2026_PUF', '... with lab blanks first, then the samples as given');
select is((select batch_code from public.extraction_batches), 'GAPS_PUF_2026_20260504', '... and its code, without the last day');
select is((select steps from public.extraction_batches), public.zz_steps(), '... and its own copy of the steps');
select is(public.zz_status(public.zz_s(1)), 'extracted/2026-05-04', 'the samples are extracted since the first day');
select is(public.zz_pending('samples'), null, 'nothing of it waits for approval');
select is(public.zz_pending('sample_events'), null, '... in the Sample Bank either');
select lives_ok($$select public.zz_start(1, '2026-05-04', array[public.zz_s(2), public.zz_s(1)], 2)$$, 'sent twice');
select is((select count(*)::int from public.extraction_batches), 1, '... it starts once');
select throws_ok($$select public.zz_start(2, '2026-05-04', array[public.zz_s(1)])$$, 'HH410', null, 'a sample is in one batch only');
select throws_ok($$select public.zz_start(2, '2026-05-04', '{}')$$, '23514', null, 'a batch needs a sample');
select throws_ok($$select public.zz_start(2, '2026-05-04', array[(select id from public.samples where sample_code = 'GAPS_AF01_Q1_2025_PUF')])$$, '23514', null, '... of its year');
select throws_ok($$select public.zz_start(2, '2026-05-04', array[(select id from public.samples where sample_code = 'GAPS_AF01_Q1_2026_SIP')])$$, '23514', null, '... and sampler');
select throws_ok($$select public.zz_start(2, '2026-05-04', array[(select id from public.samples where kind = 'lab_blank' limit 1)])$$, '23514', null, 'lab blanks are made here, not chosen');
select throws_ok($$select public.zz_start(2, '2026-05-04', array[gen_random_uuid()])$$, 'HH410', null, 'a sample that is gone');
select lives_ok($$select public.zz_start(2, '2026-05-04', array[public.zz_s(3)])$$, 'a second batch on the same day');
select is((select batch_code from public.extraction_batches where id = public.zz_b(2)), 'GAPS_PUF_2026_20260504_B', '... has a letter');
select is(public.zz_items(2), '1:GAPS_LB_20260504_PUF_C 2:GAPS_AF03_Q1_2026_PUF', '... and its lab blank the next one');
select throws_ok($$update public.extraction_batches set year = 2025$$, '42501', null, 'what a batch is about cannot change');
select throws_ok($$insert into public.extraction_batches (project_id, sampler, year, started_on, batch_code, procedure_id, steps)
  values (public.zz_project(), 'PUF', 2026, '2026-05-04', 'x', public.zz_proc('T-1'), '[]')$$, '42501', null, 'batches start only with start_batch()');
select throws_ok($$insert into public.batch_items (batch_id, position, sample_id) values (public.zz_b(1), 9, public.zz_s(4))$$, '42501', null, '... and samples join only with its functions');

-- Samples and lab blanks later on.
select lives_ok($$select public.change_batch_samples(public.zz_b(1), array[public.zz_s(4)], 1)$$, 'one more sample and lab blank');
select is(public.zz_items(1), '1:GAPS_LB_20260504_PUF_A 2:GAPS_LB_20260504_PUF_B 3:GAPS_AF02_Q1_2026_PUF 4:GAPS_AF01_Q1_2026_PUF 5:GAPS_AF04_Q1_2026_PUF 6:GAPS_LB_20260504_PUF_D', '... get the next numbers');
select lives_ok($$select public.change_batch_samples(public.zz_b(1), '{}', 0, array[public.zz_item(1, 5), public.zz_item(1, 6)])$$, 'taken out again');
select is(public.zz_status(public.zz_s(4)), 'received/2026-04-01/22', '... the sample is back in its freezer');
select is((select count(*)::int from public.samples where sample_code = 'GAPS_LB_20260504_PUF_D'), 0, '... and the lab blank is gone');
select throws_ok($$select public.change_batch_samples(public.zz_b(1), '{}', 0, array[gen_random_uuid()])$$, 'HH410', null, 'an item that is not there');
select throws_ok($$select public.change_batch_samples(public.zz_b(2), '{}', 0, array(select id from public.batch_items where batch_id = public.zz_b(2)))$$, '23514', null, 'a batch is never empty');

-- Another first day.
select lives_ok($$update public.extraction_batches set started_on = '2026-05-05' where id = public.zz_b(1)$$, 'the first day is corrected');
select is(public.zz_items(1), '1:GAPS_LB_20260505_PUF_A 2:GAPS_LB_20260505_PUF_B 3:GAPS_AF02_Q1_2026_PUF 4:GAPS_AF01_Q1_2026_PUF', '... the lab blanks follow');
select is(public.zz_status(public.zz_s(1)), 'extracted/2026-05-05', '... and so do the samples');
select is((select batch_code from public.extraction_batches where id = public.zz_b(1)), 'GAPS_PUF_2026_20260505', '... and the code');
select throws_ok($$update public.extraction_batches set finished_on = '2026-05-01' where id = public.zz_b(1)$$, '23514', null, 'it cannot end before it starts');

-- The Sample Bank cannot contradict the batch.
select public.zz_as(5);
select throws_ok($$update public.sample_events set removed = true where event = 'extracted'$$, '42501', null, '"extracted" by a batch is not taken back by hand');
select throws_ok($$update public.samples set extraction_date = '2026-05-09' where sample_code = 'GAPS_LB_20260505_PUF_A'$$, '42501', null, 'the day of its lab blank follows the batch');
select throws_ok($$delete from public.samples where id = public.zz_s(1); insert into public.sample_events (sample_id, event, batch_id) values (public.zz_s(4), 'extracted', public.zz_b(1))$$, '42501', null, 'nobody can claim that a batch extracted something');
select lives_ok($$insert into public.sample_events (sample_id, event, happened_on) values (public.zz_s(5), 'extracted', '2026-05-04')$$, 'extracted by hand stays possible');
select is((select count(*)::int from public.extraction_batches), 0, 'someone with a role only there does not see batches');

-- ---------------------------------------------------------------------------
-- Boxes.
-- ---------------------------------------------------------------------------
select public.zz_as(2);
select is(public.zz_box(1, 1, 'a', public.zz_done(100)) ->> 'status', 'saved', 'a box is filled in');
select is((select concat_ws('/', result, volume_ul, vial, done_on) from public.batch_entries), 'done/100/2/2026-05-04', '... with volume, vial and day');
select is((select person_id from public.batch_entries), private.current_person_id(), '... by who recorded it');
select is(public.zz_box(1, 1, 'a', public.zz_done(100)) ->> 'status', 'saved', 'sent twice');
select is((select count(*)::int from public.audit_log where table_name = 'batch_entries'), 1, '... it is recorded once');
select is(public.zz_box(1, 1, 'a', public.zz_done(90)) ->> 'status', 'saved', 'the same person corrects it without having seen the answer');
select is((select volume_ul from public.batch_entries), 90::numeric, '... and the newer value counts');
select is(public.zz_box(1, 1, 'c', public.zz_done(100)) -> 'row' ->> 'volume_ul', null, 'a tick has no volume');
select is(public.zz_box(1, 1, 'b', public.zz_done() || '{"method":" 13 "}') -> 'row' ->> 'method', '13', 'an ASE run has a method');
select is(public.zz_box(1, 1, 'z', public.zz_done()) ->> 'status', 'refused', 'a step that is not in the batch');
select is(public.zz_box(1, 9, 'a', public.zz_done(5) || '{"item_id":"00000000-0000-4000-c000-000000000999"}') ->> 'status', 'refused', 'a sample that is not in the batch');
select is(public.zz_box(1, 2, 'a', public.zz_done(100) || '{"vial":9}') ->> 'status', 'refused', 'a vial that does not exist');
select is((select count(*)::int from public.batch_entries), 3, '... leave nothing behind');
select is((select string_agg(x ->> 'status', ',') from jsonb_array_elements(public.save_entries(jsonb_build_array(
    jsonb_build_object('entry', jsonb_build_object('batch_id', public.zz_b(1), 'item_id', public.zz_item(1, 2), 'step_id', 'z', 'result', 'done')),
    jsonb_build_object('entry', jsonb_build_object('batch_id', public.zz_b(1), 'item_id', public.zz_item(1, 2), 'step_id', 'c') || public.zz_done())))) x),
  'refused,saved', 'one bad entry does not stop the others');
select is(public.zz_box(1, 1, 'c', '{"result":null}', public.zz_done()) ->> 'status', 'saved', 'a tick is taken back');
select is((select concat_ws('/', result, done_on, person_id) from public.batch_entries where step_id = 'c' and item_id = public.zz_item(1, 1)), '', '... and the box is empty');
select is(public.save_entries(jsonb_build_array(jsonb_build_object('entry', jsonb_build_object('batch_id', public.zz_b(1), 'item_id', null, 'step_id', 'b', 'result', 'not_used')))) -> 0 ->> 'status',
  'saved', 'a whole step is not used');
select is(public.zz_box(1, 2, 'b', '{"result":"not_used"}') ->> 'status', 'refused', '... which cannot be said of one sample');
select is(public.zz_pending('batch_entries'), null, 'none of it waits for approval');
select is((select concat_ws('/', step_name, vial) from public.last_vials), 'recovery/2', 'the vial used last is offered next time');
select throws_ok($$update public.extraction_batches set steps = steps - 0 where id = public.zz_b(1)$$, '42501', null, 'a step that is filled in stays');
select lives_ok($$update public.extraction_batches set steps = steps || '[{"id":"x","day":2,"part":0,"kind":"check","confirm":true,"name":"Extra"}]' where id = public.zz_b(1)$$, 'a step is added to this batch');
select is((select jsonb_array_length(steps) from public.procedures), 3, '... not to the procedure');
select throws_ok($$delete from public.batch_entries$$, '42501', null, 'boxes are emptied, never deleted');

-- Two people and the same box. Base is what the second one saw.
select public.zz_as(7);
select is(public.zz_box(1, 1, 'a', public.zz_done(60), null) ->> 'status', 'clash', 'someone else filled it in meanwhile');
select is((public.zz_box(1, 1, 'a', public.zz_done(60), null) -> 'row' ->> 'volume_ul')::numeric, 90::numeric, '... the answer has their value');
select is(public.zz_box(1, 1, 'a', public.zz_done(90), null) ->> 'status', 'saved', 'the same value twice is no clash');
select is((select p.full_name from public.batch_entries e join public.people p on p.id = e.person_id where e.step_id = 'a' and e.item_id = public.zz_item(1, 1)), 'First Contributor', '... and the first one keeps it');
select is(public.zz_box(1, 1, 'a', public.zz_done(90), null, '{"not_kept":{"volume_ul":60}}') ->> 'status', 'saved', 'theirs is right');
select is((select not_kept from public.batch_entries where step_id = 'a' and item_id = public.zz_item(1, 1)), '{"volume_ul":60}'::jsonb, '... and the other value stays on record');
select is(public.zz_pending('batch_entries'), null, '... without approval');
select is(public.zz_box(1, 2, 'c', (select to_jsonb(e) || '{"comment":"Example"}' from public.batch_entries e where e.item_id = public.zz_item(1, 2) and e.step_id = 'c'), public.zz_done()) ->> 'status', 'saved', 'a comment on somebody else''s entry');
select is(public.zz_pending('batch_entries'), null, '... is free');
select is(public.zz_box(1, 1, 'b', public.zz_done() || '{"method":"15"}', public.zz_done() || '{"method":"13"}') ->> 'status', 'saved', 'mine is right');
select ok((select needs_review from public.batch_entries where step_id = 'b' and item_id = public.zz_item(1, 1)), '... which changes what someone else recorded, so it waits');
select public.zz_as(4);
select is(public.zz_box(1, 1, 'a', public.zz_done(95), public.zz_done(90)) ->> 'status', 'saved', 'an editor changes what others recorded');
select ok(not (select needs_review from public.batch_entries where step_id = 'a' and item_id = public.zz_item(1, 1)), '... without approval');
select is(public.deny_changes(public.zz_pending('batch_entries')), 1, 'the editor denies the method');
select is((select method from public.batch_entries where step_id = 'b' and item_id = public.zz_item(1, 1)), '13', '... which goes back');

-- Own work is free to correct for a day.
reset role;
alter table public.batch_entries disable trigger user;
update public.batch_entries set updated_at = now() - interval '2 days', updated_by = (select id from public.people where email = 'contr@example.org');
alter table public.batch_entries enable trigger user;
set local role authenticated;
select public.zz_as(2);
select is(public.zz_box(1, 2, 'c', '{"result":null}', public.zz_done() || '{"comment":"Example"}') ->> 'status', 'saved', 'an old tick is taken back');
select ok((select needs_review from public.batch_entries where step_id = 'c' and item_id = public.zz_item(1, 2)), '... and waits for approval');

-- ---------------------------------------------------------------------------
-- Finishing.
-- ---------------------------------------------------------------------------
select lives_ok($$update public.extraction_batches set finished_on = '2026-05-08' where id = public.zz_b(1)$$, 'a contributor finishes the batch');
select is((select concat_ws('/', batch_code, needs_review) from public.extraction_batches where id = public.zz_b(1)), 'GAPS_PUF_2026_20260505-20260508/f', '... and the code is complete');
select is(public.zz_box(1, 2, 'x', public.zz_done()) ->> 'status', 'saved', 'something is filled in later');
select ok((select needs_review from public.batch_entries where step_id = 'x'), '... and waits for approval');
select throws_ok($$select public.change_batch_samples(public.zz_b(1), array[public.zz_s(4)])$$, '42501', null, 'the samples of a finished batch are for editors');
select throws_ok($$select public.delete_batch(public.zz_b(1))$$, '42501', null, '... and so is deleting it');
select lives_ok($$update public.extraction_batches set finished_on = null where id = public.zz_b(1)$$, 'whoever just finished it can open it again');
select ok(not (select needs_review from public.extraction_batches where id = public.zz_b(1)), '... without approval');
update public.extraction_batches set finished_on = '2026-05-08' where id = public.zz_b(1);
select public.zz_as(7);
update public.extraction_batches set finished_on = '2026-05-09' where id = public.zz_b(1);
select ok((select needs_review from public.extraction_batches where id = public.zz_b(1)), 'someone else changing the last day waits');

-- ---------------------------------------------------------------------------
-- Deleting a batch that was a mistake.
-- ---------------------------------------------------------------------------
select throws_ok($$select public.delete_batch(public.zz_b(2))$$, '42501', null, 'not somebody else''s');
select public.zz_as(2);
select is(public.zz_box(2, 1, 'c', public.zz_done()) ->> 'status', 'saved', 'with something filled in');
select lives_ok($$select public.delete_batch(public.zz_b(2))$$, 'whoever started it deletes it');
select is(public.zz_status(public.zz_s(3)), 'received/2026-04-01/22', '... its sample is back in the freezer');
select is((select count(*)::int from public.samples where sample_code = 'GAPS_LB_20260504_PUF_C'), 0, '... and its lab blank gone');
select is((select count(*)::int from public.batch_entries where batch_id = public.zz_b(2)), 0, '... with what was filled in');
select lives_ok($$select public.zz_start(3, '2026-05-06', array[public.zz_s(3)], 0)$$, 'the sample can go in another batch, also without a lab blank');

-- ---------------------------------------------------------------------------
-- Who may do what.
-- ---------------------------------------------------------------------------
select public.zz_as(3);
select is((select count(*)::int from public.extraction_batches), 2, 'a viewer sees the batches');
select is((select count(*)::int from public.batch_samples where batch_id = public.zz_b(1)), 4, '... with their samples');
select ok(exists (select 1 from public.batch_samples where short_code = 'AF01'), '... and sites');
select ok(exists (select 1 from public.standards), '... and standards');
select throws_ok($$select public.zz_start(4, '2026-05-06', array[public.zz_s(6)])$$, '42501', null, '... but cannot start one');
select throws_ok($$select public.change_batch_samples(public.zz_b(3), array[public.zz_s(6)])$$, '42501', null, '... change its samples');
select throws_ok($$select public.delete_batch(public.zz_b(3))$$, '42501', null, '... delete it');
select is(public.zz_box(3, 1, 'c', public.zz_done()) ->> 'status', 'refused', '... fill in a box');
select is(public.zz_box(1, 1, 'a', public.zz_done(1)) ->> 'status', 'refused', '... change one');
select throws_ok($$insert into public.procedures (code, title, sampler) values ('T-7', 'X', 'PUF')$$, '42501', null, '... or add a procedure');
update public.extraction_batches set notes = 'x';
select is((select count(*)::int from public.extraction_batches where notes = 'x'), 0, '... or write about a batch');

select public.zz_as(8);
select is((select count(*)::int from public.procedures) + (select count(*)::int from public.extraction_batches) + (select count(*)::int from public.batch_items)
  + (select count(*)::int from public.batch_entries) + (select count(*)::int from public.batch_samples) + (select count(*)::int from public.last_vials), 0, 'a visitor with another app sees none of it');
select public.zz_as(6);
select throws_ok($$select public.zz_start(4, '2026-05-06', array[public.zz_s(6)])$$, '42501', null, 'nor can someone without a role do anything');

reset role;
set local role anon;
select throws_ok('select * from public.extraction_batches', '42501', null, 'not signed in: no batches');
select throws_ok('select * from public.batch_entries', '42501', null, '... no entries');
select throws_ok('select * from public.procedures', '42501', null, '... no procedures');
select throws_ok('select public.save_entries(''[]'')', '42501', null, '... and nothing to send');
reset role;

select * from finish();
rollback;
