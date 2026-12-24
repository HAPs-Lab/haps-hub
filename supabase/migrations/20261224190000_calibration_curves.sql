-- =============================================================================
-- 20261224190000_calibration_curves.sql
-- Affects: standards (new Curves tab), hub (Review page shows the new records).
--
--   1. calibration_curves: one record per curve, with everything that went into each of
--      its vials (levels A, B, C...) in one column, so that a curve is saved, approved,
--      denied and restored as a whole.
--   2. The database checks every curve: each level is a complete recipe made of
--      standards and solvents, and its volumes add up.
--   3. Standards and vials used in a curve stay: the two functions that already did this
--      for recipes now look at curves too.
--
-- Concentrations are not stored: the app computes them from the volumes and the recipes
-- of the standards.
--
-- No curves are added here. The released version of the app keeps working.
-- New tables get no privileges by default, so section 5 grants them.
--
-- Never edit this file once it has been applied; add a new migration instead.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Table
-- -----------------------------------------------------------------------------

create table public.calibration_curves (
  id              uuid primary key default gen_random_uuid(),
  name            text not null check (btrim(name) <> ''),
  prepared_by     uuid references public.people (id),
  prepared_on     date,
  final_volume_ul double precision not null check (final_volume_ul > 0 and final_volume_ul < 'infinity'),
  levels          jsonb not null,
  notes           text,
  needs_review    boolean not null default false,
  created_at      timestamptz not null default now(),
  created_by      uuid references public.people (id),
  updated_at      timestamptz not null default now(),
  updated_by      uuid references public.people (id)
);
-- Curves have no code: the name and the day tell them apart.
create unique index calibration_curves_name_key
  on public.calibration_curves (lower(btrim(name)), coalesce(prepared_on, '-infinity'::date));

comment on table public.calibration_curves is 'Calibration curves, one record per preparation, with what went into each vial. Contributors'' changes are marked as pending. Owner app: standards.';
comment on column public.calibration_curves.id is 'Internal key; other apps can link to it, so names can be corrected.';
comment on column public.calibration_curves.name is 'Name of the curve. The same name can be used again on another day.';
comment on column public.calibration_curves.prepared_by is 'Who prepared it, when they are in People.';
comment on column public.calibration_curves.prepared_on is 'Day it was prepared.';
comment on column public.calibration_curves.final_volume_ul is 'Final volume of every level in µL.';
comment on column public.calibration_curves.levels is 'What went into each vial, in order: the first is level A. [{sources: [{volume_ul, standard_id, vial}], solvents: [{solvent, volume_ul}]}]. Volumes in µL; those of a level add up to the final volume.';
comment on column public.calibration_curves.notes is 'Free notes.';
comment on column public.calibration_curves.needs_review is 'True while a contributor''s change waits for approval. Kept by the database.';
comment on column public.calibration_curves.created_at is 'Set by the database.';
comment on column public.calibration_curves.created_by is 'Set by the database.';
comment on column public.calibration_curves.updated_at is 'Set by the database.';
comment on column public.calibration_curves.updated_by is 'Set by the database.';

-- -----------------------------------------------------------------------------
-- 2. Rules of a curve
-- -----------------------------------------------------------------------------

-- Every standard, with its vial, that goes into some level.
create function private.curve_sources(p_levels jsonb)
returns table (standard_id uuid, vial integer)
language sql immutable set search_path = ''
as $$
  select distinct (s ->> 'standard_id')::uuid, (s ->> 'vial')::integer
  from jsonb_array_elements(p_levels) l, jsonb_array_elements(l -> 'sources') s
$$;
revoke all on function private.curve_sources(jsonb) from public, anon;

-- Each level is checked like the recipe of a standard, but holds only standards and solvents.
create function private.check_curve()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  level jsonb;
  letter text;
  n integer := 0;
begin
  if tg_op = 'UPDATE' and new.levels = old.levels and new.final_volume_ul = old.final_volume_ul then
    return new;
  end if;
  if jsonb_typeof(new.levels) <> 'array' or jsonb_array_length(new.levels) not between 1 and 26 then
    raise exception 'A curve has 1 to 26 levels.' using errcode = '22023';
  end if;

  for level in select * from jsonb_array_elements(new.levels) loop
    letter := chr(65 + n);
    n := n + 1;
    if jsonb_typeof(level) <> 'object'
       or jsonb_typeof(level -> 'sources') is distinct from 'array'
       or jsonb_typeof(level -> 'solvents') is distinct from 'array'
       or (level - array['sources', 'solvents']) <> '{}' then
      raise exception 'Level % is not complete.', letter using errcode = '22023';
    end if;
    if jsonb_array_length(level -> 'sources') = 0
       or exists (select 1 from jsonb_array_elements(level -> 'sources') s where s ->> 'standard_id' is null) then
      raise exception 'Level % needs standards of the register.', letter using errcode = '22023';
    end if;
    if exists (select 1 from jsonb_array_elements(level -> 'sources') s
               group by s ->> 'standard_id', coalesce(s ->> 'vial', '1') having count(*) > 1)
       or exists (select 1 from jsonb_array_elements(level -> 'solvents') s
                  group by s ->> 'solvent' having count(*) > 1) then
      raise exception 'Level % has the same standard or solvent twice.', letter using errcode = '22023';
    end if;
    perform private.check_recipe(new.id, level || jsonb_build_object('final_volume_ul', new.final_volume_ul));
  end loop;
  return new;
end;
$$;
revoke all on function private.check_curve() from public, anon;

-- -----------------------------------------------------------------------------
-- 3. Standards used in a curve stay (both functions replace the ones of
--    20261224150000_standards_app.sql; what they did for recipes is unchanged)
-- -----------------------------------------------------------------------------

-- "AB301, AB302 and 7 more": enough to know where to look.
create function private.short_list(p_names text[])
returns text
language sql immutable set search_path = ''
as $$
  select array_to_string(p_names[1:5], ', ')
    || case when cardinality(p_names) > 5 then format(' and %s more', cardinality(p_names) - 5) else '' end
$$;
revoke all on function private.short_list(text[]) from public, anon;

create or replace function private.keep_if_in_recipe()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  users text[];
begin
  select array_agg(s.code order by s.code) into users
  from public.standards s
  where s.recipe is not null and s.id <> old.id and (
    (tg_table_name = 'standards' and old.id in (select private.recipe_standards(s.recipe)))
    or (tg_table_name = 'chemicals'
        and s.recipe @> jsonb_build_object('sources', jsonb_build_array(jsonb_build_object(
              'chemicals', jsonb_build_array(jsonb_build_object('chemical_id', old.id))))))
  );
  if users is not null then
    raise exception 'It is used in the recipe of %.', private.short_list(users) using errcode = '23503';
  end if;

  if tg_table_name = 'standards' then
    select array_agg(c.name || coalesce(to_char(c.prepared_on, ' (YYYY-MM-DD)'), '') order by c.prepared_on desc nulls last, c.name) into users
    from public.calibration_curves c
    where old.id in (select u.standard_id from private.curve_sources(c.levels) u);
    if users is not null then
      raise exception 'It is used in the calibration curve %.', private.short_list(users) using errcode = '23503';
    end if;
  end if;
  return old;
end;
$$;

create or replace function private.prepare_standard()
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

  if tg_op = 'UPDATE' and new.vials < old.vials then
    if exists (
      select 1 from public.standards s, jsonb_array_elements(s.recipe -> 'sources') src
      where src ->> 'standard_id' = new.id::text and (src ->> 'vial')::integer > new.vials
    ) then
      raise exception 'One of these vials was used to make another standard.' using errcode = '23503';
    end if;
    if exists (
      select 1 from public.calibration_curves c, private.curve_sources(c.levels) u
      where u.standard_id = new.id and u.vial > new.vials
    ) then
      raise exception 'One of these vials was used in a calibration curve.' using errcode = '23503';
    end if;
  end if;
  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- 4. Standard triggers (run in alphabetical order)
-- -----------------------------------------------------------------------------

create trigger a_standard_columns before insert or update on public.calibration_curves
  for each row execute function private.set_standard_columns();
create trigger b_check_curve before insert or update on public.calibration_curves
  for each row execute function private.check_curve();
create trigger c_guard_review before insert or update on public.calibration_curves
  for each row execute function private.guard_review('standards');
create trigger z_audit after insert or update or delete on public.calibration_curves
  for each row execute function private.audit_change('standards');

-- -----------------------------------------------------------------------------
-- 5. Row-level security and grants: members read, Standards contributors add and edit,
--    the admin deletes (editors deny pending entries instead).
-- -----------------------------------------------------------------------------

alter table public.calibration_curves enable row level security;

create policy calibration_curves_select on public.calibration_curves for select to authenticated
  using ((select private.is_member()));
create policy calibration_curves_insert on public.calibration_curves for insert to authenticated
  with check ((select private.has_app_role('standards', 'contributor')));
create policy calibration_curves_update on public.calibration_curves for update to authenticated
  using ((select private.has_app_role('standards', 'contributor')))
  with check ((select private.has_app_role('standards', 'contributor')));
create policy calibration_curves_delete on public.calibration_curves for delete to authenticated
  using ((select private.is_admin()));

revoke all on public.calibration_curves from anon, authenticated;
grant select, insert, update, delete on public.calibration_curves to authenticated;
