-- =============================================================================
-- 20261228100000_extraction_app.sql
-- Affects: extraction (first version), sample-bank (samples in a batch become extracted;
-- lab blanks come from batches), hub (Review page shows the new records).
--
--   1. procedures: the steps of each way of extracting, by day.
--   2. extraction_batches: samples extracted together, with their own copy of the steps.
--      batch_items: the samples and lab blanks of a batch, numbered.
--      batch_entries: one box of the batch sheet, a step of one sample.
--   3. Views batch_samples (the items with their names) and last_vials (which vial was
--      used last for a standard).
--   4. Rules: codes, letters, valid steps, and a sample in a batch is extracted.
--   5. Approval: routine work never waits; changes to a finished batch and to what someone
--      else recorded do.
--   6. start_batch(), change_batch_samples(), delete_batch(), and save_entries(), which
--      takes what a phone kept while it had no connection.
--   7. Who sees and changes what. People with a role only in this app also read the
--      samples, sites and standards that batches point to.
--
-- No batches or procedures are added here: they are entered in the app.
-- New tables get no privileges by default, so section 9 grants them.
--
-- Never edit this file once it has been applied; add a new migration instead.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Procedures
-- -----------------------------------------------------------------------------

create table public.procedures (
  id           uuid primary key default gen_random_uuid(),
  code         text not null check (code = btrim(code) and code <> ''),
  title        text not null check (btrim(title) <> ''),
  sampler      text not null,
  parts        text[] not null default '{}',
  steps        jsonb not null default '[]',
  active       boolean not null default true,
  needs_review boolean not null default false,
  created_at   timestamptz not null default now(),
  created_by   uuid references public.people (id),
  updated_at   timestamptz not null default now(),
  updated_by   uuid references public.people (id)
);
create unique index procedures_code_key on public.procedures (upper(code));

comment on table public.procedures is 'Ways of extracting samples, with their steps by day. Changing one never changes the batches that already started. Contributors'' changes are marked as pending. Owner app: extraction.';
comment on column public.procedures.id is 'Internal key; batches link to it.';
comment on column public.procedures.code is 'Code of the written procedure, with its version as in the document.';
comment on column public.procedures.title is 'Short name: what it is for.';
comment on column public.procedures.sampler is 'Vocabulary list sampler_media: the sampler it is for.';
comment on column public.procedures.parts is 'Names of the parts a sample is divided into, in order (Fraction 1, Fraction 2). Empty when it stays whole.';
comment on column public.procedures.steps is 'List of steps in order: id, day, part (0 = whole sample, 1 = first of parts), kind (check, standard, ase), confirm (whether the operator ticks it), name, how (instructions); for a standard also volume_ul, role (list standard_role) and some (only for some samples); for an ASE run also method and sequence.';
comment on column public.procedures.active is 'Inactive procedures stay on old batches but cannot be picked for new ones.';
comment on column public.procedures.needs_review is 'True while a contributor''s change waits for approval. Kept by the database.';
comment on column public.procedures.created_at is 'Set by the database.';
comment on column public.procedures.created_by is 'Set by the database.';
comment on column public.procedures.updated_at is 'Set by the database.';
comment on column public.procedures.updated_by is 'Set by the database.';

-- -----------------------------------------------------------------------------
-- 2. Batches
-- -----------------------------------------------------------------------------

create table public.extraction_batches (
  id           uuid primary key default gen_random_uuid(),
  project_id   uuid not null references public.projects (id),
  sampler      text not null,
  year         integer not null check (year between 1990 and 2100),
  started_on   date not null,
  finished_on  date,
  letter       text check (letter ~ '^[B-Z]$'),
  batch_code   text not null,
  procedure_id uuid not null references public.procedures (id),
  parts        text[] not null default '{}',
  steps        jsonb not null,
  notes        text check (btrim(notes) <> ''),
  needs_review boolean not null default false,
  created_at   timestamptz not null default now(),
  created_by   uuid references public.people (id),
  updated_at   timestamptz not null default now(),
  updated_by   uuid references public.people (id),
  constraint extraction_batches_days_check check (finished_on >= started_on)
);
create unique index extraction_batches_start_key on public.extraction_batches
  (project_id, sampler, year, started_on, coalesce(letter, 'A'));

comment on table public.extraction_batches is 'Samples extracted together: one network, sampler and year. Added with start_batch(). Contributors'' changes to a finished batch are marked as pending. Owner app: extraction.';
comment on column public.extraction_batches.id is 'Internal key.';
comment on column public.extraction_batches.project_id is 'Network or project of the samples.';
comment on column public.extraction_batches.sampler is 'Vocabulary list sampler_media; the same as the procedure''s.';
comment on column public.extraction_batches.year is 'Year the samples are from.';
comment on column public.extraction_batches.started_on is 'First day of the extraction. The lab blanks are named after it, and the samples are extracted since then.';
comment on column public.extraction_batches.finished_on is 'Last day; empty while the batch is open.';
comment on column public.extraction_batches.letter is 'B, C... when several batches of the same samples start on one day; empty for the first.';
comment on column public.extraction_batches.batch_code is 'Code of the batch (GAPS_SIP_2022_20231205-20231208). Always built by the database; the last day is added when the batch is finished.';
comment on column public.extraction_batches.procedure_id is 'Procedure it started with.';
comment on column public.extraction_batches.parts is 'Copy of the parts of the procedure at the start.';
comment on column public.extraction_batches.steps is 'Copy of the steps of the procedure at the start, plus steps added to this batch. Same shape as procedures.steps.';
comment on column public.extraction_batches.notes is 'Comment about the whole batch.';
comment on column public.extraction_batches.needs_review is 'True while a contributor''s change waits for approval. Kept by the database.';
comment on column public.extraction_batches.created_at is 'Set by the database.';
comment on column public.extraction_batches.created_by is 'Set by the database.';
comment on column public.extraction_batches.updated_at is 'Set by the database.';
comment on column public.extraction_batches.updated_by is 'Set by the database.';

create table public.batch_items (
  id         uuid primary key default gen_random_uuid(),
  batch_id   uuid not null references public.extraction_batches (id) on delete cascade,
  position   integer not null check (position between 1 and 99),
  sample_id  uuid not null unique references public.samples (id),
  created_at timestamptz not null default now(),
  created_by uuid references public.people (id),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.people (id),
  unique (batch_id, position)
);

comment on table public.batch_items is 'Samples and lab blanks of each batch. Changed with start_batch(), change_batch_samples() and delete_batch(). Owner app: extraction.';
comment on column public.batch_items.id is 'Internal key.';
comment on column public.batch_items.batch_id is 'The batch.';
comment on column public.batch_items.position is 'Number of the sample in the batch, as written on cells and tubes. It never changes.';
comment on column public.batch_items.sample_id is 'The sample or lab blank. It can be in one batch only.';
comment on column public.batch_items.created_at is 'Set by the database.';
comment on column public.batch_items.created_by is 'Set by the database.';
comment on column public.batch_items.updated_at is 'Set by the database.';
comment on column public.batch_items.updated_by is 'Set by the database.';

create table public.batch_entries (
  id           uuid primary key default gen_random_uuid(),
  batch_id     uuid not null references public.extraction_batches (id) on delete cascade,
  item_id      uuid references public.batch_items (id) on delete cascade,
  step_id      text not null,
  result       text check (result in ('done', 'not_done', 'problem', 'not_used')),
  volume_ul    numeric check (volume_ul > 0),
  standard_id  uuid references public.standards (id),
  vial         integer check (vial between 1 and 26),
  method       text,
  comment      text,
  done_on      date,
  person_id    uuid references public.people (id),
  not_kept     jsonb,
  needs_review boolean not null default false,
  created_at   timestamptz not null default now(),
  created_by   uuid references public.people (id),
  updated_at   timestamptz not null default now(),
  updated_by   uuid references public.people (id),
  constraint batch_entries_not_used_check check (result is null or (result = 'not_used') = (item_id is null))
);
create unique index batch_entries_box_key on public.batch_entries (item_id, step_id) where item_id is not null;
create unique index batch_entries_step_key on public.batch_entries (batch_id, step_id) where item_id is null;
create index batch_entries_batch_idx on public.batch_entries (batch_id);
create index batch_entries_standard_idx on public.batch_entries (standard_id, updated_at desc) where standard_id is not null;

comment on table public.batch_entries is 'The boxes of the batch sheet: what was done to one sample in one step, or that a step was not used. Written with save_entries(). Contributors'' changes to what others recorded are marked as pending. Owner app: extraction.';
comment on column public.batch_entries.id is 'Internal key.';
comment on column public.batch_entries.batch_id is 'The batch.';
comment on column public.batch_entries.item_id is 'The sample in the batch; empty for a step that was not used at all.';
comment on column public.batch_entries.step_id is 'Id of the step, in the steps of the batch.';
comment on column public.batch_entries.result is 'done, not_done or problem; not_used for a whole step. Empty when it was taken back.';
comment on column public.batch_entries.volume_ul is 'Volume of the standard that was added, in microlitres.';
comment on column public.batch_entries.standard_id is 'Standard that was added.';
comment on column public.batch_entries.vial is 'Vial of that standard: 1 is a, 2 is b.';
comment on column public.batch_entries.method is 'Number of the ASE method.';
comment on column public.batch_entries.comment is 'What happened.';
comment on column public.batch_entries.done_on is 'Day it was done.';
comment on column public.batch_entries.person_id is 'Who did it; the person who records it unless said otherwise.';
comment on column public.batch_entries.not_kept is 'Another value that somebody entered for this box without a connection, and that was not kept.';
comment on column public.batch_entries.needs_review is 'True while a contributor''s change waits for approval. Kept by the database.';
comment on column public.batch_entries.created_at is 'Set by the database.';
comment on column public.batch_entries.created_by is 'Set by the database.';
comment on column public.batch_entries.updated_at is 'Set by the database.';
comment on column public.batch_entries.updated_by is 'Set by the database.';

alter table public.sample_events add column batch_id uuid references public.extraction_batches (id) on delete set null;
create index sample_events_batch_idx on public.sample_events (batch_id) where batch_id is not null;
comment on column public.sample_events.batch_id is 'Only for extracted: the extraction batch that recorded it.';

-- -----------------------------------------------------------------------------
-- 3. Views. They run with the rights of the person asking (security_invoker).
-- -----------------------------------------------------------------------------

create view public.batch_samples with (security_invoker = true) as
select i.id, i.batch_id, i.position, i.sample_id,
       s.sample_code, s.kind, s.project_id, s.year, s.sampler, s.quarter, s.replicate, s.extraction_date,
       t.short_code, t.name as site_name
from public.batch_items i
join public.samples s on s.id = i.sample_id
left join public.sites t on t.id = s.site_id;

comment on view public.batch_samples is 'The samples and lab blanks of every batch, with what they are called.';
comment on column public.batch_samples.id is 'Key of the item in batch_items.';
comment on column public.batch_samples.short_code is 'Site, without the network; empty for lab blanks.';
comment on column public.batch_samples.site_name is 'Name of the site; empty for lab blanks.';

create view public.last_vials with (security_invoker = true) as
select distinct on (lower(s.step ->> 'name'))
       lower(s.step ->> 'name') as step_name, e.standard_id, e.vial, e.done_on
from public.batch_entries e
join public.extraction_batches b on b.id = e.batch_id
cross join lateral (
  select x.value as step from jsonb_array_elements(b.steps) x where x.value ->> 'id' = e.step_id
) s
where e.result = 'done' and e.standard_id is not null
order by lower(s.step ->> 'name'), e.updated_at desc;

comment on view public.last_vials is 'For each standard step, by its name in small letters: the vial used last, in any batch.';
comment on column public.last_vials.step_name is 'Name of the step in small letters.';
comment on column public.last_vials.standard_id is 'Standard used last.';
comment on column public.last_vials.vial is 'Its vial: 1 is a.';
comment on column public.last_vials.done_on is 'Day it was used.';

-- -----------------------------------------------------------------------------
-- 4. Rules of this app
-- -----------------------------------------------------------------------------

-- Refuses steps that the screens could not show. p_parts is how many parts there are.
create function private.check_steps(p_steps jsonb, p_parts integer)
returns void
language plpgsql stable security definer set search_path = ''
as $$
declare
  s jsonb;
begin
  if jsonb_typeof(p_steps) is distinct from 'array' or jsonb_array_length(p_steps) > 200 then
    raise exception 'The steps must be a list.' using errcode = '23514';
  end if;
  if (select count(*) <> count(distinct x.value ->> 'id') from jsonb_array_elements(p_steps) x) then
    raise exception 'Two steps have the same id.' using errcode = '23514';
  end if;
  for s in select x.value from jsonb_array_elements(p_steps) x loop
    if coalesce(btrim(s ->> 'name'), '') = '' or coalesce(s ->> 'id', '') = '' then
      raise exception 'Every step needs a name.' using errcode = '23514';
    end if;
    if coalesce(s ->> 'kind', '') not in ('check', 'standard', 'ase')
       or jsonb_typeof(s -> 'confirm') is distinct from 'boolean'
       or coalesce(s ->> 'day', '') !~ '^[1-9][0-9]?$'
       or coalesce(s ->> 'part', '') !~ '^[0-9]$' or (s ->> 'part')::integer > p_parts then
      raise exception 'The step "%" is not complete.', s ->> 'name' using errcode = '23514';
    end if;
    if s ->> 'kind' = 'standard' then
      if jsonb_typeof(s -> 'volume_ul') is distinct from 'number' or (s ->> 'volume_ul')::numeric <= 0 then
        raise exception 'The standard "%" needs a volume.', s ->> 'name' using errcode = '23514';
      end if;
      if not exists (select 1 from public.vocab v where v.list = 'standard_role' and v.code = s ->> 'role') then
        raise exception 'The standard "%" needs a use.', s ->> 'name' using errcode = '23514';
      end if;
    end if;
  end loop;
end;
$$;
revoke all on function private.check_steps(jsonb, integer) from public, anon;

create function private.prepare_procedure()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.check_steps(new.steps, cardinality(new.parts));
  return new;
end;
$$;
revoke all on function private.prepare_procedure() from public, anon;

-- First letter that is free for a lab blank of a day. Lab blanks always have a letter.
create function private.free_blank_letter(p_project uuid, p_day date, p_sampler text)
returns text
language plpgsql stable security definer set search_path = ''
as $$
declare
  found_letter text;
begin
  select chr(n) into found_letter
  from generate_series(65, 90) n
  where not exists (
    select 1 from public.samples s
    where s.kind = 'lab_blank' and s.project_id = p_project and s.extraction_date = p_day
      and s.sampler = p_sampler and coalesce(s.replicate, 'A') = chr(n)
  )
  order by n limit 1;
  if found_letter is null then
    raise exception 'This day has 26 lab blanks already.' using errcode = '23514';
  end if;
  return found_letter;
end;
$$;
revoke all on function private.free_blank_letter(uuid, date, text) from public, anon;

-- Code and letter; what a batch is about never changes.
create function private.prepare_batch()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  proj text := (select p.code from public.projects p where p.id = new.project_id);
begin
  if tg_op = 'UPDATE' and (new.project_id, new.sampler, new.year, new.procedure_id)
                          is distinct from (old.project_id, old.sampler, old.year, old.procedure_id) then
    raise exception 'The network, sampler, year and procedure of a batch cannot change. Delete it and start it again.'
      using errcode = '42501';
  end if;
  perform private.check_steps(new.steps, cardinality(new.parts));
  if tg_op = 'UPDATE' and new.steps is distinct from old.steps and exists (
    select 1 from public.batch_entries e
    where e.batch_id = new.id and e.result is not null
      and not exists (select 1 from jsonb_array_elements(new.steps) x where x.value ->> 'id' = e.step_id)
  ) then
    raise exception 'A step that is filled in cannot be removed.' using errcode = '42501';
  end if;
  if tg_op = 'INSERT' or new.started_on <> old.started_on then
    -- Two people starting a batch at the same moment get different letters.
    perform pg_advisory_xact_lock(hashtext('extraction_batches'));
    select case when n = 65 then null else chr(n) end into new.letter
    from generate_series(65, 90) n
    where not exists (
      select 1 from public.extraction_batches b
      where b.id <> new.id and b.project_id = new.project_id and b.sampler = new.sampler and b.year = new.year
        and b.started_on = new.started_on and coalesce(b.letter, 'A') = chr(n)
    )
    order by n limit 1;
  end if;
  new.batch_code := concat_ws('_', proj, new.sampler, new.year,
    concat_ws('-', to_char(new.started_on, 'YYYYMMDD'), to_char(new.finished_on, 'YYYYMMDD')), new.letter);
  return new;
end;
$$;
revoke all on function private.prepare_batch() from public, anon;

-- Another first day: the lab blanks are named after it, and the samples were extracted then.
create function private.follow_batch_start()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  blank uuid;
begin
  for blank in
    select s.id from public.batch_items i join public.samples s on s.id = i.sample_id
    where i.batch_id = new.id and s.kind = 'lab_blank' order by i.position
  loop
    update public.samples
       set extraction_date = new.started_on,
           replicate = private.free_blank_letter(new.project_id, new.started_on, new.sampler)
     where id = blank;
  end loop;
  update public.sample_events set happened_on = new.started_on where batch_id = new.id and not removed;
  return null;
end;
$$;
revoke all on function private.follow_batch_start() from public, anon;

-- A box belongs to a sample and a step of the batch, and holds only what fits the step.
create function private.prepare_entry()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  b public.extraction_batches;
  step jsonb;
begin
  if tg_op = 'UPDATE' and (new.batch_id, new.item_id, new.step_id) is distinct from (old.batch_id, old.item_id, old.step_id) then
    raise exception 'An entry cannot move to another sample or step.' using errcode = '42501';
  end if;
  if new.item_id is not null and not exists (
    select 1 from public.batch_items i where i.id = new.item_id and i.batch_id = new.batch_id
  ) then
    raise exception 'This sample is no longer in the batch.' using errcode = '23514';
  end if;
  select * into b from public.extraction_batches x where x.id = new.batch_id;
  select x.value into step from jsonb_array_elements(b.steps) x where x.value ->> 'id' = new.step_id;
  if step is null then
    raise exception 'This step is no longer in the batch.' using errcode = '23514';
  end if;

  new.comment := nullif(btrim(new.comment), '');
  new.method := nullif(btrim(new.method), '');
  if new.result is null or step ->> 'kind' <> 'standard' then
    new.volume_ul := null;
    new.standard_id := null;
    new.vial := null;
  end if;
  if new.result is null or step ->> 'kind' <> 'ase' then
    new.method := null;
  end if;
  if new.result is null then
    new.comment := null;
    new.done_on := null;
    new.person_id := null;
  else
    new.person_id := coalesce(new.person_id, private.current_person_id());
  end if;
  if new.standard_id is not null and new.vial > (select s.vials from public.standards s where s.id = new.standard_id) then
    raise exception 'This standard does not have that many vials.' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke all on function private.prepare_entry() from public, anon;

-- As before, plus: a lab blank in a batch has the first day of that batch.
create or replace function private.prepare_sample()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  proj text := (select p.code from public.projects p where p.id = new.project_id);
  st public.sites;
begin
  if new.kind = 'lab_blank' then
    if tg_op = 'UPDATE' and new.extraction_date is distinct from old.extraction_date and exists (
      select 1 from public.batch_items i join public.extraction_batches b on b.id = i.batch_id
      where i.sample_id = new.id and b.started_on <> new.extraction_date
    ) then
      raise exception 'This lab blank belongs to an extraction batch. Change the first day of the batch in the Extraction Tracker.'
        using errcode = '42501';
    end if;
    new.year := extract(year from new.extraction_date);
    new.sample_code := concat_ws('_', proj, 'LB', to_char(new.extraction_date, 'YYYYMMDD'), new.sampler, new.replicate);
  else
    select * into st from public.sites s where s.id = new.site_id;
    if st.project_id is distinct from new.project_id then
      raise exception 'The site belongs to another network.' using errcode = '23514';
    end if;
    new.sample_code := concat_ws('_', proj, case when new.kind = 'field_blank' then 'FB' end,
                                 st.short_code, 'Q' || new.quarter, new.year, new.sampler, new.replicate);
  end if;
  return new;
end;
$$;

-- As before, plus: "extracted" recorded by a batch stays as long as the sample is in it.
create or replace function private.prepare_sample_event()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  first_day date;
begin
  if tg_op = 'INSERT' then
    new.person_id := coalesce(new.person_id, private.current_person_id());
  elsif (new.sample_id, new.event) is distinct from (old.sample_id, old.event) then
    raise exception 'What an event is about cannot change. Take it back and record another one.' using errcode = '42501';
  end if;
  if new.batch_id is null then
    return new;
  end if;
  if tg_op = 'UPDATE' and (new.removed, new.happened_on, new.batch_id) is not distinct from (old.removed, old.happened_on, old.batch_id) then
    return new;
  end if;
  select b.started_on into first_day
  from public.batch_items i join public.extraction_batches b on b.id = i.batch_id
  where i.sample_id = new.sample_id and i.batch_id = new.batch_id;
  if new.event <> 'extracted' or new.removed = (first_day is not null)
     or (first_day is not null and new.happened_on is distinct from first_day) then
    raise exception 'This was recorded by an extraction batch. Take the sample out of the batch in the Extraction Tracker.'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- 5. When a change needs approval
-- -----------------------------------------------------------------------------

-- As before, plus the Extraction Tracker. Its routine work never waits: starting and
-- finishing batches, filling in boxes, comments, and what batches do to samples. For
-- contributors, these do:
--   procedures           always;
--   extraction_batches   changing one that is finished;
--   batch_entries        anything in a finished batch, and changing what is recorded.
-- As in the Sample Bank, correcting one's own work of the last 24 hours is free.
create or replace function private.needs_approval(p_app text, p_table text, p_record jsonb, p_old jsonb)
returns boolean
language plpgsql stable security definer set search_path = ''
as $$
declare
  me uuid := private.current_person_id();
  recorded text[];
  own boolean;
begin
  if private.has_app_role(p_app, 'editor') then
    return false;
  end if;
  if p_table = 'people' then
    return not (
      coalesce((p_old ->> 'id')::uuid = me, false)
      or (p_record ->> 'kind' = 'site_contact' and private.has_app_role('sites', 'editor'))
    );
  end if;
  if p_table in ('calendar_entries', 'calendar_notes') then
    return (p_record ->> 'year')::integer < extract(year from now() at time zone 'America/Toronto');
  end if;

  if p_table in ('extraction_batches', 'batch_entries') then
    own := coalesce((p_old ->> 'updated_by')::uuid = me, false)
       and (p_old ->> 'updated_at')::timestamptz > now() - interval '1 day'
       and not (p_old ->> 'needs_review')::boolean;
    if p_table = 'extraction_batches' then
      return p_old ->> 'finished_on' is not null and not own;
    end if;
    if exists (select 1 from public.extraction_batches b
               where b.id = (p_record ->> 'batch_id')::uuid and b.finished_on is not null) then
      return true;
    end if;
    return p_old ->> 'result' is not null and not own and exists (
      select 1 from jsonb_object_keys(p_old) k
      where k not in ('updated_at', 'updated_by', 'needs_review', 'comment', 'not_kept')
        and p_old -> k <> 'null'::jsonb
        and p_old -> k is distinct from p_record -> k
    );
  end if;

  if p_table not in ('samples', 'sample_events') then
    return true;
  end if;
  -- Lab blanks, and "extracted" recorded by a batch, follow from the batch.
  if p_table = 'samples' and p_record ->> 'kind' = 'lab_blank' then
    return false;
  end if;
  if p_table = 'sample_events' and p_old ->> 'batch_id' is not null and private.has_app_role('extraction', 'contributor') then
    return false;
  end if;

  if p_old is null then
    return p_table = 'samples';
  end if;
  select array_agg(k) into recorded
  from jsonb_object_keys(p_old) k
  where k not in ('updated_at', 'updated_by', 'needs_review', 'notes', 'sample_code')
    and p_old -> k <> 'null'::jsonb
    and p_old -> k is distinct from p_record -> k;
  if recorded is null then
    return false;
  end if;
  if (p_old ->> 'needs_review')::boolean then
    return true;
  end if;
  if p_table = 'sample_events' then
    return (p_old ->> 'created_by')::uuid is distinct from me
        or (p_old ->> 'created_at')::timestamptz < now() - interval '1 day';
  end if;
  return exists (
    select 1 from unnest(recorded) c
    where not exists (
      select 1 from public.audit_log l
      where l.table_name = p_table and l.record_id = (p_old ->> 'id')::uuid
        and l.changed_by = me and l.changed_at > now() - interval '1 day'
        and l.new_values -> c = p_old -> c
        and (l.action = 'insert' or c = any (l.changed_columns))
    )
  );
end;
$$;

-- -----------------------------------------------------------------------------
-- 6. Standard triggers (run in alphabetical order)
-- -----------------------------------------------------------------------------

create trigger a_standard_columns before insert or update on public.procedures
  for each row execute function private.set_standard_columns();
create trigger b_check_vocab before insert or update on public.procedures
  for each row execute function private.check_vocab('sampler:sampler_media');
create trigger b_prepare_procedure before insert or update on public.procedures
  for each row execute function private.prepare_procedure();
create trigger c_guard_review before insert or update on public.procedures
  for each row execute function private.guard_review('extraction');
create trigger z_audit after insert or update or delete on public.procedures
  for each row execute function private.audit_change('extraction');

create trigger a_standard_columns before insert or update on public.extraction_batches
  for each row execute function private.set_standard_columns();
create trigger b_check_vocab before insert or update on public.extraction_batches
  for each row execute function private.check_vocab('sampler:sampler_media');
create trigger b_prepare_batch before insert or update on public.extraction_batches
  for each row execute function private.prepare_batch();
create trigger c_guard_review before insert or update on public.extraction_batches
  for each row execute function private.guard_review('extraction');
create trigger d_follow_start after update on public.extraction_batches
  for each row when (new.started_on is distinct from old.started_on)
  execute function private.follow_batch_start();
create trigger z_audit after insert or update or delete on public.extraction_batches
  for each row execute function private.audit_change('extraction');

create trigger a_standard_columns before insert or update on public.batch_items
  for each row execute function private.set_standard_columns();
create trigger z_audit after insert or update or delete on public.batch_items
  for each row execute function private.audit_change('extraction');

create trigger a_standard_columns before insert or update on public.batch_entries
  for each row execute function private.set_standard_columns();
create trigger b_prepare_entry before insert or update on public.batch_entries
  for each row execute function private.prepare_entry();
create trigger c_guard_review before insert or update on public.batch_entries
  for each row execute function private.guard_review('extraction');
create trigger z_audit after insert or update or delete on public.batch_entries
  for each row execute function private.audit_change('extraction');

-- -----------------------------------------------------------------------------
-- 7. Row-level security: people with access read, contributors add and edit
-- -----------------------------------------------------------------------------

alter table public.procedures         enable row level security;
alter table public.extraction_batches enable row level security;
alter table public.batch_items        enable row level security;
alter table public.batch_entries      enable row level security;

create policy procedures_select on public.procedures for select to authenticated
  using ((select private.has_app_role('extraction')));
create policy procedures_insert on public.procedures for insert to authenticated
  with check ((select private.has_app_role('extraction', 'contributor')));
create policy procedures_update on public.procedures for update to authenticated
  using ((select private.has_app_role('extraction', 'contributor')))
  with check ((select private.has_app_role('extraction', 'contributor')));
-- One with batches cannot be deleted by anybody (foreign key).
create policy procedures_delete on public.procedures for delete to authenticated
  using (
    (select private.has_app_role('extraction', 'editor'))
    or ((select private.has_app_role('extraction', 'contributor'))
        and created_by = (select private.current_person_id()) and created_at > now() - interval '1 day')
  );

-- Added and deleted only with the functions below, so there is no policy for that.
create policy extraction_batches_select on public.extraction_batches for select to authenticated
  using ((select private.has_app_role('extraction')));
create policy extraction_batches_update on public.extraction_batches for update to authenticated
  using ((select private.has_app_role('extraction', 'contributor')))
  with check ((select private.has_app_role('extraction', 'contributor')));

create policy batch_items_select on public.batch_items for select to authenticated
  using ((select private.has_app_role('extraction')));

-- Boxes are emptied, never deleted.
create policy batch_entries_select on public.batch_entries for select to authenticated
  using ((select private.has_app_role('extraction')));
create policy batch_entries_insert on public.batch_entries for insert to authenticated
  with check ((select private.has_app_role('extraction', 'contributor')));
create policy batch_entries_update on public.batch_entries for update to authenticated
  using ((select private.has_app_role('extraction', 'contributor')))
  with check ((select private.has_app_role('extraction', 'contributor')));

-- What batches point to.
alter policy samples_select on public.samples
  using ((select private.has_app_role('sample-bank')) or (select private.has_app_role('extraction')));
alter policy sample_events_select on public.sample_events
  using ((select private.has_app_role('sample-bank')) or (select private.has_app_role('extraction')));
alter policy sites_select on public.sites
  using ((select private.has_app_role('sites')) or (select private.has_app_role('sample-bank'))
         or (select private.has_app_role('extraction')));
alter policy standards_select on public.standards
  using ((select private.has_app_role('standards')) or (select private.has_app_role('extraction')));

-- -----------------------------------------------------------------------------
-- 8. Batches: several changes in one go, or none
-- -----------------------------------------------------------------------------

-- Puts samples and new lab blanks in a batch and marks them as extracted in the Sample
-- Bank. The callers check who may.
create function private.add_to_batch(p_batch uuid, p_samples uuid[], p_blanks integer, p_blanks_first boolean)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  b public.extraction_batches;
  wrong text;
  ids uuid[] := '{}';
  blank uuid;
begin
  select * into b from public.extraction_batches x where x.id = p_batch;
  if p_blanks not between 0 and 26 then
    raise exception 'That is not a number of lab blanks.' using errcode = '22023';
  end if;
  if (select count(*) from public.samples s where s.id = any (p_samples)) <> cardinality(p_samples) then
    raise exception 'A sample no longer exists. Reload the page.' using errcode = 'HH410';
  end if;
  select string_agg(s.sample_code, ', ' order by s.sample_code) into wrong
  from public.samples s
  where s.id = any (p_samples)
    and (s.kind = 'lab_blank' or (s.project_id, s.sampler, s.year) is distinct from (b.project_id, b.sampler, b.year));
  if wrong is not null then
    raise exception 'A batch has one network, sampler and year. These do not belong: %', wrong using errcode = '23514';
  end if;
  select string_agg(s.sample_code || ' (' || x.batch_code || ')', ', ' order by s.sample_code) into wrong
  from public.batch_items i
  join public.samples s on s.id = i.sample_id
  join public.extraction_batches x on x.id = i.batch_id
  where i.sample_id = any (p_samples);
  if wrong is not null then
    raise exception 'Already in a batch: %', wrong using errcode = 'HH410';
  end if;

  perform pg_advisory_xact_lock(hashtext('extraction_batches'));
  for n in 1 .. p_blanks loop
    insert into public.samples (project_id, kind, year, extraction_date, sampler, replicate)
    values (b.project_id, 'lab_blank', extract(year from b.started_on), b.started_on, b.sampler,
            private.free_blank_letter(b.project_id, b.started_on, b.sampler))
    returning id into blank;
    ids := ids || blank;
  end loop;
  ids := case when p_blanks_first then ids || p_samples else p_samples || ids end;

  insert into public.batch_items (batch_id, position, sample_id)
  select p_batch, coalesce((select max(i.position) from public.batch_items i where i.batch_id = p_batch), 0) + t.n, t.id
  from unnest(ids) with ordinality t (id, n);
  insert into public.sample_events (sample_id, event, happened_on, batch_id)
  select t.id, 'extracted', b.started_on, p_batch from unnest(ids) with ordinality t (id, n) order by t.n;
end;
$$;
revoke all on function private.add_to_batch(uuid, uuid[], integer, boolean) from public, anon;

-- Takes items out: samples are again what they were, and lab blanks disappear.
create function private.take_out_of_batch(p_batch uuid, p_items uuid[])
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  ids uuid[];
begin
  select coalesce(array_agg(i.sample_id), '{}') into ids
  from public.batch_items i where i.batch_id = p_batch and i.id = any (p_items);
  if cardinality(ids) <> cardinality(p_items) then
    raise exception 'Someone else changed the samples of this batch meanwhile. Reload the page.' using errcode = 'HH410';
  end if;
  if exists (
    select 1 from public.sample_events e join public.samples s on s.id = e.sample_id
    where s.id = any (ids) and s.kind = 'lab_blank' and not e.removed and e.batch_id is distinct from p_batch
  ) then
    raise exception 'Something else is recorded about this lab blank in the Sample Bank, so it cannot be taken out.'
      using errcode = '42501';
  end if;
  delete from public.batch_items i where i.batch_id = p_batch and i.id = any (p_items);
  update public.sample_events e set removed = true
   where e.batch_id = p_batch and e.sample_id = any (ids) and not e.removed;
  delete from public.samples s where s.id = any (ids) and s.kind = 'lab_blank';
end;
$$;
revoke all on function private.take_out_of_batch(uuid, uuid[]) from public, anon;

-- Starts a batch with these samples, in this order, after p_blanks new lab blanks. The
-- steps are copied from the procedure. p_id comes from the app, so that sending the same
-- batch twice starts it once.
create function public.start_batch(p_id uuid, p_project uuid, p_procedure uuid, p_year integer, p_started_on date,
                                   p_samples uuid[], p_blanks integer default 0)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  proc public.procedures;
begin
  if not private.has_app_role('extraction', 'contributor') then
    raise exception 'You need a role in the Extraction Tracker to start a batch.' using errcode = '42501';
  end if;
  if exists (select 1 from public.extraction_batches b where b.id = p_id) then
    return p_id;
  end if;
  select * into proc from public.procedures p where p.id = p_procedure;
  if proc.id is null or not proc.active then
    raise exception 'This procedure is no longer in use.' using errcode = '23514';
  end if;
  if jsonb_array_length(proc.steps) = 0 then
    raise exception 'This procedure has no steps yet.' using errcode = '23514';
  end if;
  if cardinality(p_samples) = 0 then
    raise exception 'A batch needs at least one sample.' using errcode = '23514';
  end if;
  insert into public.extraction_batches (id, project_id, sampler, year, started_on, batch_code, procedure_id, parts, steps)
  values (p_id, p_project, proc.sampler, p_year, p_started_on, '', proc.id, proc.parts, proc.steps);
  perform private.add_to_batch(p_id, p_samples, p_blanks, true);
  return p_id;
end;
$$;

-- Adds samples and lab blanks to a batch, or takes some out with everything filled in
-- for them. A finished batch only by an editor.
create function public.change_batch_samples(p_batch uuid, p_add uuid[] default '{}', p_blanks integer default 0,
                                            p_remove uuid[] default '{}')
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  b public.extraction_batches;
begin
  select * into b from public.extraction_batches x where x.id = p_batch for update;
  if not private.has_app_role('extraction', case when b.finished_on is null then 'contributor' else 'editor' end) then
    raise exception 'Only an editor can change the samples of a finished batch.' using errcode = '42501';
  end if;
  if b.id is null then
    raise exception 'This batch no longer exists.' using errcode = 'HH410';
  end if;
  if not exists (select 1 from public.batch_items i where i.batch_id = p_batch and i.id <> all (p_remove))
     and cardinality(p_add) = 0 then
    raise exception 'A batch needs at least one sample. Delete the batch instead.' using errcode = '23514';
  end if;
  perform private.take_out_of_batch(p_batch, p_remove);
  perform private.add_to_batch(p_batch, p_add, p_blanks, false);
end;
$$;

-- Deletes a batch that was started by mistake. An editor always can; whoever started it
-- for a day, as long as nobody else has filled anything in.
create function public.delete_batch(p_batch uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := private.current_person_id();
  b public.extraction_batches;
begin
  select * into b from public.extraction_batches x where x.id = p_batch for update;
  if not private.has_app_role('extraction', 'editor') and not coalesce(
    private.has_app_role('extraction', 'contributor') and b.created_by = me
    and b.created_at > now() - interval '1 day' and b.finished_on is null
    and not exists (select 1 from public.batch_entries e where e.batch_id = p_batch
                    and (e.created_by is distinct from me or e.updated_by is distinct from me)), false) then
    raise exception 'Only an editor can delete this batch.' using errcode = '42501';
  end if;
  perform private.take_out_of_batch(p_batch, array(select i.id from public.batch_items i where i.batch_id = p_batch));
  delete from public.extraction_batches x where x.id = p_batch;
end;
$$;

-- Saves boxes of the batch sheet, also those a phone kept while it had no connection.
-- Each item has:
--   entry     the box as it should be: batch_id, item_id, step_id, result, volume_ul...
--   base      the box as it was on the screen when it was changed; null when it was empty.
--             After a clash, once the person decided: the value the clash showed
--   not_kept  the value that was not chosen, to keep it on record
-- Answers each item, in the same order, with the box as it is now and a status:
--   saved     also when it was so already, so sending twice changes nothing
--   clash     someone else entered something different since "base"; nothing was changed
--   refused   it cannot be saved, with the reason in "error"
-- One item never stops the others. Runs with the rights of the person calling it.
create function public.save_entries(p_entries jsonb)
returns jsonb
language plpgsql security invoker set search_path = ''
as $$
declare
  item jsonb;
  mine public.batch_entries;
  cur public.batch_entries;
  base public.batch_entries;
  mine_is jsonb;
  cur_is jsonb;
  status text;
  answers jsonb := '[]';
begin
  for item in select x.value from jsonb_array_elements(p_entries) x loop
    begin
      mine := jsonb_populate_record(null::public.batch_entries, item -> 'entry');
      base := jsonb_populate_record(null::public.batch_entries, coalesce(nullif(item -> 'base', 'null'), '{}'));
      select * into cur from public.batch_entries e
      where e.batch_id = mine.batch_id and e.step_id = mine.step_id and e.item_id is not distinct from mine.item_id
      for update;
      status := 'saved';

      if cur.id is null then
        insert into public.batch_entries (batch_id, item_id, step_id, result, volume_ul, standard_id, vial, method,
                                          comment, done_on, person_id, not_kept)
        values (mine.batch_id, mine.item_id, mine.step_id, mine.result, mine.volume_ul, mine.standard_id, mine.vial,
                mine.method, mine.comment, mine.done_on, mine.person_id, nullif(item -> 'not_kept', 'null'))
        returning * into cur;
      else
        mine_is := jsonb_build_array(mine.result, mine.volume_ul, mine.standard_id, mine.vial, mine.method, mine.comment);
        cur_is := jsonb_build_array(cur.result, cur.volume_ul, cur.standard_id, cur.vial, cur.method, cur.comment);
        if mine_is <> cur_is and cur.updated_by is distinct from private.current_person_id()
           and cur_is <> jsonb_build_array(base.result, base.volume_ul, base.standard_id, base.vial, base.method, base.comment) then
          status := 'clash';
        elsif mine_is = cur_is and jsonb_typeof(item -> 'not_kept') = 'object' then
          -- The value that was there is right; the other one stays on record.
          update public.batch_entries e set not_kept = item -> 'not_kept' where e.id = cur.id returning * into cur;
        elsif mine_is <> cur_is
              -- Only the person or the day was corrected.
              or (base.result is not null and (mine.person_id, mine.done_on) is distinct from (cur.person_id, cur.done_on)
                  and (base.person_id, base.done_on) is not distinct from (cur.person_id, cur.done_on)) then
          update public.batch_entries e
             set result = mine.result, volume_ul = mine.volume_ul, standard_id = mine.standard_id, vial = mine.vial,
                 method = mine.method, comment = mine.comment, done_on = mine.done_on, person_id = mine.person_id,
                 not_kept = coalesce(nullif(item -> 'not_kept', 'null'), e.not_kept)
           where e.id = cur.id
          returning * into cur;
        end if;
      end if;
      answers := answers || jsonb_build_array(jsonb_build_object('status', status, 'row', to_jsonb(cur)));
    exception
      -- Two phones filling in the same box at the same moment: sent again, it is a normal one.
      when unique_violation or serialization_failure or deadlock_detected then
        answers := answers || jsonb_build_array(jsonb_build_object('status', 'again'));
      when others then
        answers := answers || jsonb_build_array(jsonb_build_object('status', 'refused', 'error', sqlerrm, 'code', sqlstate));
    end;
  end loop;
  return answers;
end;
$$;

revoke all on function public.start_batch(uuid, uuid, uuid, integer, date, uuid[], integer) from public, anon;
revoke all on function public.change_batch_samples(uuid, uuid[], integer, uuid[]) from public, anon;
revoke all on function public.delete_batch(uuid) from public, anon;
revoke all on function public.save_entries(jsonb) from public, anon;
grant execute on function public.start_batch(uuid, uuid, uuid, integer, date, uuid[], integer) to authenticated;
grant execute on function public.change_batch_samples(uuid, uuid[], integer, uuid[]) to authenticated;
grant execute on function public.delete_batch(uuid) to authenticated;
grant execute on function public.save_entries(jsonb) to authenticated;

-- -----------------------------------------------------------------------------
-- 9. Grants
-- -----------------------------------------------------------------------------

revoke all on public.procedures, public.extraction_batches, public.batch_items, public.batch_entries,
  public.batch_samples, public.last_vials from anon, authenticated;
grant select, insert, update, delete on public.procedures to authenticated;
grant select, update on public.extraction_batches to authenticated;
grant select on public.batch_items to authenticated;
grant select, insert, update on public.batch_entries to authenticated;
grant select on public.batch_samples, public.last_vials to authenticated;
