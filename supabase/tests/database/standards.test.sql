-- Tests for 20261224150000_standards_app.sql: codes, vials, recipes, what may be deleted,
-- who may do what, and approval of a recipe as a whole. Made-up data only.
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
create function public.zz_chem(n text) returns uuid language sql as $$ select id from public.chemicals where name = n $$;
create function public.zz_std(c text) returns uuid language sql as $$ select id from public.standards where code = c $$;
create function public.zz_pending(t text) returns bigint[] language sql as
$$ select array_agg(id order by id) from public.audit_log where review_status = 'needs_review' and table_name = t $$;
-- One bottle of chemical c: 100 µL at conc into 1,000 µL, filled up with two solvents.
create function public.zz_mix(c text, conc numeric default 1000) returns jsonb language sql as
$$ select jsonb_build_object('final_volume_ul', 1000,
     'sources', jsonb_build_array(jsonb_build_object('volume_ul', 100, 'vendor', 'Vendor X', 'catalogue_code', 'X-1', 'solvent', 'MeOH',
       'chemicals', jsonb_build_array(jsonb_build_object('chemical_id', public.zz_chem(c), 'concentration_pg_ul', conc)))),
     'solvents', '[{"solvent":"ISO","volume_ul":600},{"solvent":"EA","volume_ul":300}]'::jsonb) $$;
create function public.zz_dilution(c text, vial int default null) returns jsonb language sql as
$$ select jsonb_build_object('final_volume_ul', 1000,
     'sources', jsonb_build_array(jsonb_strip_nulls(jsonb_build_object('volume_ul', 100, 'standard_id', coalesce(public.zz_std(c), gen_random_uuid()), 'vial', vial))),
     'solvents', '[{"solvent":"ISO","volume_ul":900}]'::jsonb) $$;
grant execute on function public.zz_as(int), public.zz_chem(text), public.zz_std(text), public.zz_pending(text),
  public.zz_mix(text, numeric), public.zz_dilution(text, int) to authenticated;

select is((select count(*)::int from public.vocab where list = 'standard_role'), 4, 'four roles of standards');
select is((select count(*)::int from public.vocab where list = 'solvent'), 13, 'the usual solvents');

set local role authenticated;

-- ---------------------------------------------------------------------------
-- An editor: chemicals, codes and vials.
-- ---------------------------------------------------------------------------
select public.zz_as(4);
select lives_ok($$insert into public.chemicals (name, cas) values ('Example A', '50-00-0'), ('Example B', null)$$, 'an editor adds chemicals');
select ok(not exists (select 1 from public.chemicals where needs_review), '... which are not pending');
select throws_ok($$insert into public.chemicals (name) values ('EXAMPLE a')$$, '23505', null, 'the same name only once, whatever the capitals');
select throws_ok($$insert into public.chemicals (name, cas) values ('Example C', '50000')$$, '23514', null, 'a CAS number has its own form');

select lives_ok($$insert into public.standards (initials, number, code, name, standard_role, vials, recipe)
  values ('AB', 301, 'x', 'Example mix', 'native', 3, public.zz_mix('Example A'))$$, 'a mix, filled up with two solvents');
select is((select code from public.standards), 'AB301', 'the database builds the code');
select throws_ok($$insert into public.standards (initials, number, code, name) values ('CD', 301, 'x', 'Same number')$$,
  '23505', null, 'the number is used once in the whole lab');
select throws_ok($$insert into public.standards (number, code, name) values (302, 'x', 'No initials')$$, '23514', null, 'a number needs initials');
select lives_ok($$insert into public.standards (code, name) values ('Old7', 'Older standard')$$, 'an older code, without a recipe');
select throws_ok($$insert into public.standards (code, name) values ('ab301', 'Twice')$$, '23505', null, 'codes are unique, whatever the capitals');
select throws_ok($$insert into public.standards (code, name, standard_role) values ('Q1', 'x', 'other')$$, '23514', null, 'the role must be in the list');

update public.standards set empty_vials = '{3,1,3}' where code = 'AB301';
select is((select empty_vials from public.standards where code = 'AB301'), '{1,3}'::int[], 'vials can be marked as empty');
select throws_ok($$update public.standards set empty_vials = '{4}' where code = 'AB301'$$, '22023', null, '... if they exist');

-- ---------------------------------------------------------------------------
-- Recipes.
-- ---------------------------------------------------------------------------
select lives_ok($$insert into public.standards (initials, number, code, name, recipe)
  values ('AB', 302, 'x', 'Example dilution', public.zz_dilution('AB301', 2))$$, 'a dilution of vial b');
select throws_ok($$insert into public.standards (code, name, recipe) values ('Q1', 'x', public.zz_dilution('AB301', 4))$$,
  '23503', null, 'the vial must exist');
select throws_ok($$insert into public.standards (code, name, recipe) values ('Q1', 'x', public.zz_dilution('Nope'))$$,
  '23503', null, 'so must the standard');
select throws_ok($$update public.standards set recipe = public.zz_dilution('AB302') where code = 'AB301'$$,
  '22023', 'A standard cannot be made from itself.', 'no standard is made from itself, however indirectly');
select throws_ok($$update public.standards set recipe = public.zz_dilution('AB301') where code = 'AB301'$$,
  '22023', 'A standard cannot be made from itself.', '... or directly');
select throws_ok($$insert into public.standards (code, name, recipe) values ('Q1', 'x', jsonb_set(public.zz_mix('Example A'), '{final_volume_ul}', '1100'))$$,
  '22023', null, 'the volumes must add up');
select throws_ok($$insert into public.standards (code, name, recipe) values ('Q1', 'x', jsonb_set(public.zz_mix('Example A'), '{solvents,0,solvent}', '"BEER"'))$$,
  '23514', null, 'solvents must be in the list');
select throws_ok($$insert into public.standards (code, name, recipe) values ('Q1', 'x', jsonb_set(public.zz_mix('Example A'), '{sources,0,solvent}', '"BEER"'))$$,
  '23514', null, '... also in the bottle');
select throws_ok($$insert into public.standards (code, name, recipe) values ('Q1', 'x', public.zz_mix('Nope'))$$,
  '23503', null, 'chemicals must exist');
select throws_ok($$insert into public.standards (code, name, recipe) values ('Q1', 'x', public.zz_mix('Example A', 0))$$,
  '22023', null, 'concentrations are above zero');
select throws_ok($$insert into public.standards (code, name, recipe) values ('Q1', 'x', public.zz_mix('Example A') || '{"extra":1}')$$,
  '22023', null, 'nothing unexpected in a recipe');
select throws_ok($$insert into public.standards (code, name, recipe) values ('Q1', 'x', '{"final_volume_ul":10,"sources":[],"solvents":[{"solvent":"ISO","volume_ul":10}]}')$$,
  '22023', null, 'something goes in');
select throws_ok($$insert into public.standards (code, name, recipe) values ('Q1', 'x', '[]')$$, '22023', null, 'a recipe has a fixed form');
select throws_ok($$update public.standards set vials = 1, empty_vials = '{}' where code = 'AB301'$$, '23503', null, 'a vial used in a recipe stays');

-- ---------------------------------------------------------------------------
-- A contributor: everything is pending, a recipe as one change.
-- ---------------------------------------------------------------------------
select public.zz_as(2);
insert into public.chemicals (name) values ('Example D');
select ok((select needs_review from public.chemicals where name = 'Example D'), 'a contributor''s chemical is pending');
insert into public.standards (initials, number, code, name, recipe) values ('EF', 303, 'x', 'New mix', public.zz_mix('Example D'));
select ok((select needs_review from public.standards where code = 'EF303'), '... and so is a standard made with it');
select is(array_length(public.zz_pending('standards'), 1), 1, '... as one change, whatever is in it');
update public.standards set recipe = public.zz_mix('Example B', 5000) where code = 'AB301';
update public.standards set needs_review = false;
select is((select count(*)::int from public.standards where needs_review), 2, 'nobody clears the marker by hand');
select throws_ok($$select public.approve_changes(public.zz_pending('standards'))$$, '42501', null, 'a contributor cannot approve');
delete from public.standards;
select is((select count(*)::int from public.standards), 4, '... or delete');

select public.zz_as(4);
select throws_ok($$select public.deny_changes(public.zz_pending('chemicals'))$$, '23503', null, 'a chemical in use cannot be denied away');
select is(public.deny_changes(public.zz_pending('standards')), 2, 'an editor denies both standards');
select is((select recipe from public.standards where code = 'AB301'), public.zz_mix('Example A'), '... so the old recipe is back, whole');
select is(public.zz_std('EF303'), null, '... and the new standard is gone');
select is(public.deny_changes(public.zz_pending('chemicals')), 1, '... after which its chemical can go too');

-- ---------------------------------------------------------------------------
-- Everyone else.
-- ---------------------------------------------------------------------------
select public.zz_as(1);
select throws_ok($$delete from public.chemicals where name = 'Example A'$$, '23503', 'It is used in the recipe of AB301.', 'even the admin keeps chemicals in use');
select throws_ok($$delete from public.standards where code = 'AB301'$$, '23503', 'It is used in the recipe of AB302.', '... and standards others are made from');
select lives_ok($$delete from public.standards where code = 'Old7'$$, 'the admin deletes one entered by mistake');

select public.zz_as(3);
select is((select count(*)::int from public.standards), 2, 'a viewer sees the standards');
select throws_ok($$insert into public.standards (code, name) values ('Q1', 'x')$$, '42501', null, 'a viewer cannot add');
update public.standards set name = 'Changed';
select is((select count(*)::int from public.standards where name = 'Changed'), 0, '... or change');
select public.zz_as(5);
select is((select count(*)::int from public.chemicals), 0, 'people of other apps cannot read the chemicals');
select throws_ok($$insert into public.chemicals (name) values ('Example Z')$$, '42501', null, '... or add any');
select public.zz_as(6);
select is((select count(*)::int from public.standards) + (select count(*)::int from public.chemicals), 0, 'a login without roles sees nothing');

reset role;
set local role anon;
select throws_ok('select * from public.standards', '42501', null, 'visitors cannot read standards');
select throws_ok('select * from public.chemicals', '42501', null, '... or chemicals');
reset role;

select * from finish();
rollback;
