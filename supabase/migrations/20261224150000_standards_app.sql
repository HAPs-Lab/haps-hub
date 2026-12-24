-- =============================================================================
-- 20261224150000_standards_app.sql
-- Affects: standards (first version), hub (Review page shows the new records).
--
--   1. chemicals: every compound the lab works with, in one list. Kept general, so that
--      later apps (Air Volume Calculator) can use it too.
--   2. standards: the lab's register of stock solutions, mixes and dilutions. One record per preparation
--      (RP284); its identical vials are RP284a, RP284b... The recipe is kept in one
--      column, so that it is saved, approved, denied and restored as a whole.
--   3. Lists standard_role and solvent.
--   4. The database checks every recipe: chemicals, standards and solvents exist, the
--      volumes add up, and no standard is made from itself. Chemicals and standards used
--      in a recipe cannot be deleted.
--
-- Concentrations are not stored: the app computes them from the recipes, so they can
-- never disagree with them.
--
-- No chemicals or standards are added here: they are typed in the app.
-- New tables get no privileges by default, so section 6 grants them.
--
-- Never edit this file once it has been applied; add a new migration instead.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Lists
-- -----------------------------------------------------------------------------

insert into public.vocab (list, code, label, description, sort_order) values
  ('standard_role', 'native',    'Native',    'The compounds that are measured.', 10),
  ('standard_role', 'surrogate', 'Surrogate', 'Added before the extraction, to follow the recovery.', 20),
  ('standard_role', 'injection', 'Injection', 'Added just before the analysis.', 30),
  ('standard_role', 'internal',  'Internal',  null, 40),
  ('solvent', 'ISO',  'Iso-octane',      null, 10),
  ('solvent', 'NON',  'Nonane',          null, 20),
  ('solvent', 'HEX',  'Hexane',          null, 30),
  ('solvent', 'TOL',  'Toluene',         null, 40),
  ('solvent', 'DCM',  'Dichloromethane', null, 50),
  ('solvent', 'EA',   'Ethyl acetate',   null, 60),
  ('solvent', 'ACE',  'Acetone',         null, 70),
  ('solvent', 'MeOH', 'Methanol',        null, 80),
  ('solvent', 'ACN',  'Acetonitrile',    null, 90),
  ('solvent', 'IPA',  'Isopropanol',     null, 100),
  ('solvent', 'PE',   'Petroleum ether', null, 110),
  ('solvent', 'CHX',  'Cyclohexane',     null, 120),
  ('solvent', 'H2O',  'Water',           null, 130)
on conflict do nothing;

-- -----------------------------------------------------------------------------
-- 2. Tables
-- -----------------------------------------------------------------------------

create table public.chemicals (
  id                     uuid primary key default gen_random_uuid(),
  name                   text not null check (btrim(name) <> ''),
  synonyms               text,
  cas                    text check (cas ~ '^[1-9][0-9]{1,6}-[0-9]{2}-[0-9]$'),
  compound_class         text,
  molecular_weight_g_mol double precision check (molecular_weight_g_mol > 0),
  notes                  text,
  needs_review           boolean not null default false,
  created_at             timestamptz not null default now(),
  created_by             uuid references public.people (id),
  updated_at             timestamptz not null default now(),
  updated_by             uuid references public.people (id)
);
create unique index chemicals_name_key on public.chemicals (lower(btrim(name)));

comment on table public.chemicals is 'Chemicals the lab works with, native and labelled, shared by the apps. Contributors'' changes are marked as pending. Owner app: standards.';
comment on column public.chemicals.id is 'Internal key; recipes link to it, so names can be corrected.';
comment on column public.chemicals.name is 'The name the lab uses, usually short (PCB 28, BDE 47). Unique, whatever the capitals.';
comment on column public.chemicals.synonyms is 'Other names and abbreviations, for searching.';
comment on column public.chemicals.cas is 'CAS registry number (50-00-0). May repeat: labelled compounds are often listed under the native number.';
comment on column public.chemicals.compound_class is 'Class of compounds (PCB, PBDE), typed freely.';
comment on column public.chemicals.molecular_weight_g_mol is 'Molecular weight in g/mol.';
comment on column public.chemicals.notes is 'Free notes.';
comment on column public.chemicals.needs_review is 'True while a contributor''s change waits for approval. Kept by the database.';
comment on column public.chemicals.created_at is 'Set by the database.';
comment on column public.chemicals.created_by is 'Set by the database.';
comment on column public.chemicals.updated_at is 'Set by the database.';
comment on column public.chemicals.updated_by is 'Set by the database.';

create table public.standards (
  id            uuid primary key default gen_random_uuid(),
  initials      text check (initials ~ '^[A-Z]{1,4}$'),
  number        integer unique check (number between 1 and 99999),
  code          text not null check (code ~ '^[A-Za-z0-9][A-Za-z0-9-]*$'),
  name          text not null check (btrim(name) <> ''),
  standard_role text,
  vials         integer not null default 1 check (vials between 1 and 26),
  empty_vials   integer[] not null default '{}',
  prepared_by   uuid references public.people (id),
  prepared_on   date,
  recipe        jsonb,
  notes         text,
  needs_review  boolean not null default false,
  created_at    timestamptz not null default now(),
  created_by    uuid references public.people (id),
  updated_at    timestamptz not null default now(),
  updated_by    uuid references public.people (id),
  constraint standards_initials_and_number_check check ((initials is null) = (number is null))
);
create unique index standards_code_key on public.standards (upper(code));

comment on table public.standards is 'Register of chemical standards: stock solutions, mixes and dilutions, one record per preparation. Contributors'' changes are marked as pending. Owner app: standards.';
comment on column public.standards.id is 'Internal key; recipes and other apps link to it, so codes can be corrected.';
comment on column public.standards.initials is 'Initials of who prepared it, as in the code; empty for codes that do not follow the pattern.';
comment on column public.standards.number is 'Lab-wide sequence number (one series, whoever prepared it); empty for codes that do not follow the pattern.';
comment on column public.standards.code is 'Code on the label, without the vial letter (RP284). Built by the database from initials and number when given; typed otherwise.';
comment on column public.standards.name is 'Short name (PCB mix).';
comment on column public.standards.standard_role is 'Vocabulary list standard_role: what it is usually used as (native, surrogate, injection, internal).';
comment on column public.standards.vials is 'How many identical vials the preparation was divided into. More than one get letters in order: a, b, c...';
comment on column public.standards.empty_vials is 'Vials marked as empty, by position (1 = a). What is left in the others is not recorded.';
comment on column public.standards.prepared_by is 'Who prepared it, when they are in People.';
comment on column public.standards.prepared_on is 'Day it was prepared.';
comment on column public.standards.recipe is 'How it was made; empty when not known yet. {final_volume_ul, sources: [{volume_ul, standard_id, vial} or {volume_ul, vendor, catalogue_code, solvent, chemicals: [{chemical_id, concentration_pg_ul}]}], solvents: [{solvent, volume_ul}]}. Volumes in µL, concentrations in the source bottle in pg/µL. One source that is a standard makes it a dilution; anything else is a stock solution or mix.';
comment on column public.standards.notes is 'Free notes.';
comment on column public.standards.needs_review is 'True while a contributor''s change waits for approval. Kept by the database.';
comment on column public.standards.created_at is 'Set by the database.';
comment on column public.standards.created_by is 'Set by the database.';
comment on column public.standards.updated_at is 'Set by the database.';
comment on column public.standards.updated_by is 'Set by the database.';

-- -----------------------------------------------------------------------------
-- 3. Rules of this app
-- -----------------------------------------------------------------------------

-- Standards that a recipe is directly made from.
create function private.recipe_standards(p_recipe jsonb)
returns setof uuid
language sql immutable set search_path = ''
as $$
  select (s ->> 'standard_id')::uuid
  from jsonb_array_elements(p_recipe -> 'sources') s
  where s ? 'standard_id'
$$;
revoke all on function private.recipe_standards(jsonb) from public, anon;

-- Stops with a plain sentence when a recipe is not complete and consistent.
create function private.check_recipe(p_id uuid, p_recipe jsonb)
returns void
language plpgsql stable security definer set search_path = ''
as $$
declare
  src jsonb;
  item jsonb;
  total numeric := 0;
  final numeric;
  keys text[];
begin
  if jsonb_typeof(p_recipe) <> 'object'
     or jsonb_typeof(p_recipe -> 'final_volume_ul') is distinct from 'number'
     or jsonb_typeof(p_recipe -> 'sources') is distinct from 'array'
     or jsonb_typeof(p_recipe -> 'solvents') is distinct from 'array'
     or (p_recipe - array['final_volume_ul', 'sources', 'solvents']) <> '{}' then
    raise exception 'The recipe is not complete.' using errcode = '22023';
  end if;
  final := (p_recipe ->> 'final_volume_ul')::numeric;
  if final <= 0 or jsonb_array_length(p_recipe -> 'sources') = 0 then
    raise exception 'A recipe needs a final volume and something that goes in.' using errcode = '22023';
  end if;

  for src in select * from jsonb_array_elements(p_recipe -> 'sources') loop
    if jsonb_typeof(src -> 'volume_ul') is distinct from 'number' or (src ->> 'volume_ul')::numeric <= 0 then
      raise exception 'Everything in a recipe needs a volume above zero.' using errcode = '22023';
    end if;
    total := total + (src ->> 'volume_ul')::numeric;
    select array_agg(k) into keys from jsonb_object_keys(src) k;

    if src ? 'standard_id' then
      if not keys <@ array['volume_ul', 'standard_id', 'vial'] then
        raise exception 'The recipe is not complete.' using errcode = '22023';
      end if;
      if not exists (
        select 1 from public.standards s
        where s.id = (src ->> 'standard_id')::uuid
          and coalesce((src ->> 'vial')::integer, 1) between 1 and s.vials
      ) then
        raise exception 'A standard or vial in the recipe does not exist.' using errcode = '23503';
      end if;
    else
      if not keys <@ array['volume_ul', 'vendor', 'catalogue_code', 'solvent', 'chemicals']
         or jsonb_typeof(src -> 'chemicals') is distinct from 'array'
         or jsonb_array_length(src -> 'chemicals') = 0 then
        raise exception 'Every bottle needs at least one chemical.' using errcode = '22023';
      end if;
      if src ->> 'solvent' is not null and not exists (
        select 1 from public.vocab v where v.list = 'solvent' and v.code = src ->> 'solvent'
      ) then
        raise exception '"%" is not in the list "solvent"', src ->> 'solvent' using errcode = '23514';
      end if;
      for item in select * from jsonb_array_elements(src -> 'chemicals') loop
        if not exists (select 1 from public.chemicals c where c.id = (item ->> 'chemical_id')::uuid) then
          raise exception 'A chemical in the recipe does not exist.' using errcode = '23503';
        end if;
        if jsonb_typeof(item -> 'concentration_pg_ul') is distinct from 'number'
           or (item ->> 'concentration_pg_ul')::numeric <= 0 then
          raise exception 'Every chemical needs its concentration in the bottle.' using errcode = '22023';
        end if;
      end loop;
    end if;
  end loop;

  for item in select * from jsonb_array_elements(p_recipe -> 'solvents') loop
    if not exists (select 1 from public.vocab v where v.list = 'solvent' and v.code = item ->> 'solvent') then
      raise exception '"%" is not in the list "solvent"', coalesce(item ->> 'solvent', '') using errcode = '23514';
    end if;
    if jsonb_typeof(item -> 'volume_ul') is distinct from 'number' or (item ->> 'volume_ul')::numeric <= 0 then
      raise exception 'Everything in a recipe needs a volume above zero.' using errcode = '22023';
    end if;
    total := total + (item ->> 'volume_ul')::numeric;
  end loop;

  -- Room for rounding only.
  if abs(total - final) > final * 0.0001 then
    raise exception 'The volumes add up to % µL, not to the final volume of % µL.', total, final using errcode = '22023';
  end if;

  if exists (
    with recursive made_from (id) as (
      select private.recipe_standards(p_recipe)
      union
      select private.recipe_standards(s.recipe)
      from made_from m join public.standards s on s.id = m.id
      where s.recipe is not null
    )
    select 1 from made_from where id = p_id
  ) then
    raise exception 'A standard cannot be made from itself.' using errcode = '22023';
  end if;
end;
$$;
revoke all on function private.check_recipe(uuid, jsonb) from public, anon;

-- Builds the code, tidies the empty vials and checks the recipe.
create function private.prepare_standard()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.number is not null and new.initials is not null then
    new.code := new.initials || new.number;
  end if;

  if exists (select 1 from unnest(new.empty_vials) v where v is null or v not between 1 and new.vials) then
    raise exception 'A vial marked as empty does not exist.' using errcode = '22023';
  end if;
  new.empty_vials := array(select distinct v from unnest(new.empty_vials) v order by v);

  if new.recipe is not null and (tg_op = 'INSERT' or new.recipe is distinct from old.recipe) then
    perform private.check_recipe(new.id, new.recipe);
  end if;

  if tg_op = 'UPDATE' and new.vials < old.vials and exists (
    select 1 from public.standards s, jsonb_array_elements(s.recipe -> 'sources') src
    where src ->> 'standard_id' = new.id::text and (src ->> 'vial')::integer > new.vials
  ) then
    raise exception 'One of these vials was used to make another standard.' using errcode = '23503';
  end if;
  return new;
end;
$$;
revoke all on function private.prepare_standard() from public, anon;

-- Recipes link to chemicals and standards by key; this does what a foreign key would.
create function private.keep_if_in_recipe()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  users text;
begin
  select string_agg(s.code, ', ' order by s.code) into users
  from public.standards s
  where s.recipe is not null and s.id <> old.id and (
    (tg_table_name = 'standards' and old.id in (select private.recipe_standards(s.recipe)))
    or (tg_table_name = 'chemicals'
        and s.recipe @> jsonb_build_object('sources', jsonb_build_array(jsonb_build_object(
              'chemicals', jsonb_build_array(jsonb_build_object('chemical_id', old.id))))))
  );
  if users is not null then
    raise exception 'It is used in the recipe of %.', users using errcode = '23503';
  end if;
  return old;
end;
$$;
revoke all on function private.keep_if_in_recipe() from public, anon;

-- -----------------------------------------------------------------------------
-- 4. Standard triggers (run in alphabetical order)
-- -----------------------------------------------------------------------------

create trigger a_standard_columns before insert or update on public.chemicals
  for each row execute function private.set_standard_columns();
create trigger b_keep_if_in_recipe before delete on public.chemicals
  for each row execute function private.keep_if_in_recipe();
create trigger c_guard_review before insert or update on public.chemicals
  for each row execute function private.guard_review('standards');
create trigger z_audit after insert or update or delete on public.chemicals
  for each row execute function private.audit_change('standards');

create trigger a_standard_columns before insert or update on public.standards
  for each row execute function private.set_standard_columns();
create trigger b_check_vocab before insert or update on public.standards
  for each row execute function private.check_vocab('standard_role:standard_role');
create trigger b_keep_if_in_recipe before delete on public.standards
  for each row execute function private.keep_if_in_recipe();
create trigger b_prepare_standard before insert or update on public.standards
  for each row execute function private.prepare_standard();
create trigger c_guard_review before insert or update on public.standards
  for each row execute function private.guard_review('standards');
create trigger z_audit after insert or update or delete on public.standards
  for each row execute function private.audit_change('standards');

-- -----------------------------------------------------------------------------
-- 5. Row-level security: members read, Standards contributors add and edit, the admin
--    deletes (editors deny pending entries instead).
-- -----------------------------------------------------------------------------

alter table public.chemicals enable row level security;
alter table public.standards enable row level security;

create policy chemicals_select on public.chemicals for select to authenticated
  using ((select private.is_member()));
create policy chemicals_insert on public.chemicals for insert to authenticated
  with check ((select private.has_app_role('standards', 'contributor')));
create policy chemicals_update on public.chemicals for update to authenticated
  using ((select private.has_app_role('standards', 'contributor')))
  with check ((select private.has_app_role('standards', 'contributor')));
create policy chemicals_delete on public.chemicals for delete to authenticated
  using ((select private.is_admin()));

create policy standards_select on public.standards for select to authenticated
  using ((select private.is_member()));
create policy standards_insert on public.standards for insert to authenticated
  with check ((select private.has_app_role('standards', 'contributor')));
create policy standards_update on public.standards for update to authenticated
  using ((select private.has_app_role('standards', 'contributor')))
  with check ((select private.has_app_role('standards', 'contributor')));
create policy standards_delete on public.standards for delete to authenticated
  using ((select private.is_admin()));

-- -----------------------------------------------------------------------------
-- 6. Grants
-- -----------------------------------------------------------------------------

revoke all on public.chemicals, public.standards from anon, authenticated;
grant select, insert, update, delete on public.chemicals, public.standards to authenticated;
