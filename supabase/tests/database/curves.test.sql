-- Tests for 20261224190000_calibration_curves.sql: what a curve must be, what may be
-- deleted, who may do what, and approval of a curve as a whole. Made-up data only.
-- Run by CI with `supabase test db`; everything is rolled back at the end.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, raw_user_meta_data, aud, role) values
  ('00000000-0000-4000-b000-000000000001', 'admin@example.org',  '{"full_name":"Test Admin"}',            'authenticated', 'authenticated'),
  ('00000000-0000-4000-b000-000000000002', 'contr@example.org',  '{"full_name":"Standards Contributor"}', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-b000-000000000003', 'viewer@example.org', '{"full_name":"Standards Viewer"}',      'authenticated', 'authenticated'),
  ('00000000-0000-4000-b000-000000000004', 'editor@example.org', '{"full_name":"Standards Editor"}',      'authenticated', 'authenticated'),
  ('00000000-0000-4000-b000-000000000005', 'other@example.org',  '{"full_name":"Sites Editor"}',          'authenticated', 'authenticated'),
  ('00000000-0000-4000-b000-000000000006', 'norole@example.org', '{"full_name":"No Role"}',               'authenticated', 'authenticated');
insert into public.hub_admin (person_id) select id from public.people where email = 'admin@example.org';
insert into public.app_roles (person_id, app, role)
  select p.id, r.app, r.role from public.people p
  join (values ('contr@example.org', 'standards', 'contributor'), ('viewer@example.org', 'standards', 'viewer'),
               ('editor@example.org', 'standards', 'editor'),     ('other@example.org', 'sites', 'editor')) as r (email, app, role)
    on r.email = p.email;

create function public.zz_as(n int) returns text language sql as
$$ select set_config('request.jwt.claims', format('{"sub":"00000000-0000-4000-b000-%s","role":"authenticated"}', lpad(n::text, 12, '0')), true) $$;
create function public.zz_std(c text) returns uuid language sql as $$ select id from public.standards where code = c $$;
create function public.zz_pending(t text) returns bigint[] language sql as
$$ select array_agg(id order by id) from public.audit_log where review_status = 'needs_review' and table_name = t $$;
-- A level: v µL of standard c, filled up to 1,000 µL with two solvents.
create function public.zz_level(c text, v numeric, vial int default null) returns jsonb language sql as
$$ select jsonb_build_object(
     'sources', jsonb_build_array(jsonb_strip_nulls(jsonb_build_object('volume_ul', v, 'standard_id', coalesce(public.zz_std(c), gen_random_uuid()), 'vial', vial))),
     'solvents', jsonb_build_array(jsonb_build_object('solvent', 'ISO', 'volume_ul', 700), jsonb_build_object('solvent', 'EA', 'volume_ul', 300 - v))) $$;
create function public.zz_add(n text, l jsonb) returns void language sql as
$$ insert into public.calibration_curves (name, prepared_on, final_volume_ul, levels) values (n, '2026-01-02', 1000, l) $$;
grant execute on function public.zz_as(int), public.zz_std(text), public.zz_pending(text),
  public.zz_level(text, numeric, int), public.zz_add(text, jsonb) to authenticated;

set local role authenticated;

-- ---------------------------------------------------------------------------
-- An editor: what a curve must be.
-- ---------------------------------------------------------------------------
select public.zz_as(4);
insert into public.standards (code, name, vials) values ('Q1', 'Example stock', 3), ('Q2', 'Example dilution', 1), ('Q3', 'Not used', 1);

select lives_ok($$select public.zz_add('Example curve', jsonb_build_array(public.zz_level('Q2', 10), public.zz_level('Q2', 100), public.zz_level('Q1', 50, 2)))$$,
  'a curve whose levels change from a dilution to its stock');
select ok(not (select needs_review from public.calibration_curves), '... which is not pending');
select throws_ok($$select public.zz_add('EXAMPLE curve', jsonb_build_array(public.zz_level('Q2', 10)))$$, '23505', null, 'one curve per name and day');
select lives_ok($$insert into public.calibration_curves (name, prepared_on, final_volume_ul, levels)
  values ('Example curve', '2026-02-03', 1000, jsonb_build_array(public.zz_level('Q2', 10)))$$, '... but the name can be used again another day');

select throws_ok($$select public.zz_add('x', '[]')$$, '22023', 'A curve has 1 to 26 levels.', 'a curve has levels');
select throws_ok($$select public.zz_add('x', '{}')$$, '22023', null, '... in a list');
select throws_ok($$select public.zz_add('x', (select jsonb_agg(public.zz_level('Q2', 10)) from generate_series(1, 27)))$$, '22023', null, '... as many as there are letters');
select throws_ok($$select public.zz_add('x', jsonb_build_array(public.zz_level('Q2', 10), public.zz_level('Q2', 10) || '{"extra":1}'))$$,
  '22023', 'Level B is not complete.', 'nothing unexpected in a level');
select throws_ok($$select public.zz_add('x', '[{"sources":[],"solvents":[{"solvent":"ISO","volume_ul":1000}]}]')$$,
  '22023', 'Level A needs standards of the register.', 'a level has standards');
select throws_ok($$select public.zz_add('x', '[{"sources":[{"volume_ul":1000,"chemicals":[]}],"solvents":[]}]')$$,
  '22023', 'Level A needs standards of the register.', '... not bottles');
select throws_ok($$select public.zz_add('x', jsonb_build_array(jsonb_set(public.zz_level('Q2', 10), '{solvents,1,volume_ul}', '200')))$$,
  '22023', null, 'the volumes must add up');
select throws_ok($$select public.zz_add('x', jsonb_build_array(jsonb_set(public.zz_level('Q2', 10), '{solvents,1,solvent}', '"ISO"')))$$,
  '22023', 'Level A has the same standard or solvent twice.', 'a solvent once per level');
select throws_ok($$select public.zz_add('x', jsonb_build_array(jsonb_set(public.zz_level('Q2', 10), '{solvents,1,solvent}', '"BEER"')))$$,
  '23514', null, 'solvents must be in the list');
select throws_ok($$select public.zz_add('x', jsonb_build_array(public.zz_level('Nope', 10)))$$, '23503', null, 'standards must exist');
select throws_ok($$select public.zz_add('x', jsonb_build_array(public.zz_level('Q1', 10, 4)))$$, '23503', null, '... and their vials');
select throws_ok($$select public.zz_add('x', jsonb_build_array(public.zz_level('Q2', 0)))$$, '22023', null, 'volumes are above zero');
select throws_ok($$update public.calibration_curves set final_volume_ul = 900$$, '22023', null, 'the final volume alone cannot change');

-- ---------------------------------------------------------------------------
-- Standards in a curve stay.
-- ---------------------------------------------------------------------------
select throws_ok($$update public.standards set vials = 1 where code = 'Q1'$$, '23503', 'One of these vials was used in a calibration curve.', 'a vial used in a curve stays');
select lives_ok($$update public.standards set vials = 2 where code = 'Q1'$$, '... others can go');
select public.zz_as(1);
select throws_ok($$delete from public.standards where code = 'Q2'$$, '23503', 'It is used in the calibration curve Example curve (2026-02-03), Example curve (2026-01-02).', 'so does the standard, even for the admin');
select lives_ok($$delete from public.standards where code = 'Q3'$$, '... unless no curve uses it');
reset role;
select is(private.short_list(array['a', 'b']), 'a, b', 'a few names in full');
select is(private.short_list(array['a', 'b', 'c', 'd', 'e', 'f', 'g']), 'a, b, c, d, e and 2 more', '... many cut short');
set local role authenticated;

-- ---------------------------------------------------------------------------
-- A contributor: everything is pending, a curve as one change.
-- ---------------------------------------------------------------------------
select public.zz_as(2);
insert into public.standards (code, name) values ('Q4', 'New standard');
select public.zz_add('New curve', jsonb_build_array(public.zz_level('Q4', 10), public.zz_level('Q4', 20)));
select ok((select needs_review from public.calibration_curves where name = 'New curve'), 'a contributor''s curve is pending');
select is(array_length(public.zz_pending('calibration_curves'), 1), 1, '... as one change, whatever is in it');
update public.calibration_curves set levels = jsonb_build_array(public.zz_level('Q2', 5)), notes = 'Changed' where prepared_on = '2026-01-02' and name = 'Example curve';
update public.calibration_curves set needs_review = false;
select is((select count(*)::int from public.calibration_curves where needs_review), 2, 'nobody clears the marker by hand');
delete from public.calibration_curves;
select is((select count(*)::int from public.calibration_curves), 3, 'a contributor cannot delete');

select public.zz_as(4);
select throws_ok($$select public.deny_changes(public.zz_pending('standards'))$$, '23503', null, 'a standard in a curve cannot be denied away');
select is(public.deny_changes(public.zz_pending('calibration_curves')), 2, 'an editor denies both curves');
select is((select jsonb_array_length(levels) || coalesce(notes, '') from public.calibration_curves where prepared_on = '2026-01-02'), '3', '... so the old one is back, whole, and the new one gone');
select is(public.deny_changes(public.zz_pending('standards')), 1, '... after which its standard can go too');

-- ---------------------------------------------------------------------------
-- Everyone else.
-- ---------------------------------------------------------------------------
select public.zz_as(3);
select is((select count(*)::int from public.calibration_curves), 2, 'a viewer sees the curves');
select throws_ok($$select public.zz_add('x', jsonb_build_array(public.zz_level('Q2', 10)))$$, '42501', null, 'a viewer cannot add');
update public.calibration_curves set name = 'Changed';
select is((select count(*)::int from public.calibration_curves where name = 'Changed'), 0, '... or change');
select public.zz_as(5);
select throws_ok($$select public.zz_add('x', jsonb_build_array(public.zz_level('Q2', 10)))$$, '23503', null, 'people of other apps do not even see its standards');
select public.zz_as(6);
select is((select count(*)::int from public.calibration_curves), 0, 'a login without roles sees nothing');
select public.zz_as(1);
select lives_ok($$delete from public.calibration_curves$$, 'the admin deletes one entered by mistake');
select is((select count(*)::int from public.calibration_curves), 0, '... for good');

reset role;
set local role anon;
select throws_ok('select * from public.calibration_curves', '42501', null, 'visitors cannot read curves');
reset role;

select * from finish();
rollback;
