-- =============================================================================
-- 20261223220000_calendar_app.sql
-- Affects: calendar (first version), hub (Review page shows the new records).
--
--   1. calendar_entries: which sampler a network deploys in which quarters of a year.
--      One record can cover several quarters, for a sample that stays out all year.
--   2. calendar_notes: one comment per network and year.
--   3. New list calendar_status, and PUFmetal in the list sampler_media (added only
--      if the admin has not added it in the People app already).
--   4. Approval in the Calendar applies only to years that are over. Everything about
--      the current and later years is planning: contributors change it freely.
--      guard_review() and audit_change() ask the new private.needs_approval(); for
--      every other table the answer is the same as before.
--
-- Entries are never deleted from the app. Taking a sampler off the calendar sets
-- "removed", so that it is an edit like any other: seen in the history, and pending
-- when it touches a past year.
--
-- No entries are added here: they are imported or typed in the app.
-- New tables get no privileges by default, so section 7 grants them.
--
-- Never edit this file once it has been applied; add a new migration instead.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Lists
-- -----------------------------------------------------------------------------

insert into public.vocab (list, code, label, description, sort_order) values
  ('sampler_media',   'PUFmetal',  'PUF disk for metals', 'Polyurethane foam disk meant for metals instead of organics.', 15),
  ('calendar_status', 'planned',   'Planned',   'Meant to be deployed.', 10),
  ('calendar_status', 'executed',  'Executed',  'Was deployed.', 20),
  ('calendar_status', 'cancelled', 'Cancelled', 'Was planned but did not happen.', 30)
on conflict do nothing;

-- -----------------------------------------------------------------------------
-- 2. Tables
-- -----------------------------------------------------------------------------

create table public.calendar_entries (
  id           uuid primary key default gen_random_uuid(),
  project_id   uuid not null references public.projects (id),
  year         integer not null check (year between 1950 and 2100),
  quarter      integer not null check (quarter between 1 and 4),
  last_quarter integer not null,
  sampler      text not null,
  archive      boolean not null default false,
  status       text not null default 'planned',
  removed      boolean not null default false,
  needs_review boolean not null default false,
  created_at   timestamptz not null default now(),
  created_by   uuid references public.people (id),
  updated_at   timestamptz not null default now(),
  updated_by   uuid references public.people (id),
  constraint calendar_entries_quarters_check check (last_quarter between quarter and 4),
  constraint calendar_entries_place_key unique (project_id, year, quarter, sampler)
);

comment on table public.calendar_entries is 'Deployments of each network by year and quarter, planned and past. Typed by hand; not linked to the Sample Bank. Contributors'' changes to past years are marked as pending. Owner app: calendar.';
comment on column public.calendar_entries.id is 'Internal key.';
comment on column public.calendar_entries.project_id is 'Network the deployment belongs to.';
comment on column public.calendar_entries.year is 'Calendar year. The network year is year - projects.start_year + 1.';
comment on column public.calendar_entries.quarter is 'Quarter of deployment, 1 to 4 (1 = January to March).';
comment on column public.calendar_entries.last_quarter is 'Last quarter the sample covers; the same as quarter unless it is an integrated sample (1 to 4 = the whole year).';
comment on column public.calendar_entries.sampler is 'Vocabulary list sampler_media (PUF, SIP, PUFmetal).';
comment on column public.calendar_entries.archive is 'True when the samples are kept in the freezers for later analysis.';
comment on column public.calendar_entries.status is 'Vocabulary list calendar_status (planned, executed, cancelled).';
comment on column public.calendar_entries.removed is 'True when it was taken off the calendar. Adding the same sampler again uses the same record.';
comment on column public.calendar_entries.needs_review is 'True while a contributor''s change waits for approval. Kept by the database.';
comment on column public.calendar_entries.created_at is 'Set by the database.';
comment on column public.calendar_entries.created_by is 'Set by the database.';
comment on column public.calendar_entries.updated_at is 'Set by the database.';
comment on column public.calendar_entries.updated_by is 'Set by the database.';

create table public.calendar_notes (
  id           uuid primary key default gen_random_uuid(),
  project_id   uuid not null references public.projects (id),
  year         integer not null check (year between 1950 and 2100),
  note         text check (btrim(note) <> ''),
  needs_review boolean not null default false,
  created_at   timestamptz not null default now(),
  created_by   uuid references public.people (id),
  updated_at   timestamptz not null default now(),
  updated_by   uuid references public.people (id),
  constraint calendar_notes_place_key unique (project_id, year)
);

comment on table public.calendar_notes is 'One comment per network and year of the calendar. Contributors'' changes to past years are marked as pending. Owner app: calendar.';
comment on column public.calendar_notes.id is 'Internal key.';
comment on column public.calendar_notes.project_id is 'The network.';
comment on column public.calendar_notes.year is 'Calendar year.';
comment on column public.calendar_notes.note is 'The comment; empty after it is cleared.';
comment on column public.calendar_notes.needs_review is 'True while a contributor''s change waits for approval. Kept by the database.';
comment on column public.calendar_notes.created_at is 'Set by the database.';
comment on column public.calendar_notes.created_by is 'Set by the database.';
comment on column public.calendar_notes.updated_at is 'Set by the database.';
comment on column public.calendar_notes.updated_by is 'Set by the database.';

-- -----------------------------------------------------------------------------
-- 3. When a change needs approval
-- -----------------------------------------------------------------------------

-- True when a change by the signed-in person has to wait for approval: always for
-- people below editor, except in the Calendar, where only years that are over count.
-- The lab is in Toronto, so that is where the year ends.
create function private.needs_approval(p_app text, p_table text, p_record jsonb)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select not private.has_app_role(p_app, 'editor')
     and (
       p_table not in ('calendar_entries', 'calendar_notes')
       or (p_record ->> 'year')::integer < extract(year from now() at time zone 'America/Toronto')
     )
$$;
revoke all on function private.needs_approval(text, text, jsonb) from public, anon;

-- As before, but asks needs_approval() instead of looking only at the role.
create or replace function private.guard_review()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  book text[] := array['updated_at', 'updated_by', 'needs_review'];
begin
  -- Migrations and the sign-in service are trusted.
  if not private.is_api_call() then
    return new;
  end if;
  new.needs_review :=
    exists (
      select 1 from public.audit_log l
      where l.table_name = tg_table_name and l.record_id = new.id and l.review_status = 'needs_review'
    )
    or (
      private.needs_approval(tg_argv[0], tg_table_name, to_jsonb(new))
      and (tg_op = 'INSERT' or (to_jsonb(new) - book) is distinct from (to_jsonb(old) - book))
    );
  return new;
end;
$$;

-- As before, but asks needs_approval() instead of looking only at the role.
create or replace function private.audit_change()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  old_j jsonb := case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) else null end;
  new_j jsonb := case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) else null end;
  rec uuid := coalesce(new_j ->> 'id', old_j ->> 'id')::uuid;
  changed text[];
  status text := 'not_needed';
begin
  if tg_op = 'UPDATE' then
    select coalesce(array_agg(k order by k), '{}') into changed
    from jsonb_object_keys(new_j) k
    where k not in ('updated_at', 'updated_by')
      and new_j -> k is distinct from old_j -> k;
    -- Nothing but bookkeeping changed (for example an approval clearing the marker).
    if changed = '{}' or changed = '{needs_review}' then
      return null;
    end if;
  end if;

  if new_j ? 'needs_review' and private.is_api_call()
     and private.needs_approval(tg_argv[0], tg_table_name, new_j) then
    status := 'needs_review';
  end if;

  -- A deleted record has nothing left to approve.
  if tg_op = 'DELETE' then
    update public.audit_log
       set review_status = 'rolled_back', reviewed_by = private.current_person_id(), reviewed_at = now()
     where table_name = tg_table_name and record_id = rec and review_status = 'needs_review';
  end if;

  insert into public.audit_log (app, table_name, record_id, action, old_values, new_values,
                                changed_columns, changed_by, review_status)
  values (tg_argv[0], tg_table_name, rec, lower(tg_op), old_j, new_j, changed,
          private.current_person_id(), status);
  return null;
end;
$$;

-- What a record is about never changes. Otherwise a past entry could be moved to a
-- later year, where changes need no approval.
create function private.keep_calendar_place()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if (to_jsonb(new) -> 'project_id', to_jsonb(new) -> 'year', to_jsonb(new) -> 'quarter', to_jsonb(new) -> 'sampler')
     is distinct from
     (to_jsonb(old) -> 'project_id', to_jsonb(old) -> 'year', to_jsonb(old) -> 'quarter', to_jsonb(old) -> 'sampler') then
    raise exception 'The network, year, quarter and sampler of a calendar record cannot change. Take it off and add a new one.'
      using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function private.keep_calendar_place() from public, anon;

-- -----------------------------------------------------------------------------
-- 4. Standard triggers (run in alphabetical order)
-- -----------------------------------------------------------------------------

create trigger a_standard_columns before insert or update on public.calendar_entries
  for each row execute function private.set_standard_columns();
create trigger b_check_vocab before insert or update on public.calendar_entries
  for each row execute function private.check_vocab('sampler:sampler_media', 'status:calendar_status');
create trigger b_keep_place before update on public.calendar_entries
  for each row execute function private.keep_calendar_place();
create trigger c_guard_review before insert or update on public.calendar_entries
  for each row execute function private.guard_review('calendar');
create trigger z_audit after insert or update or delete on public.calendar_entries
  for each row execute function private.audit_change('calendar');

create trigger a_standard_columns before insert or update on public.calendar_notes
  for each row execute function private.set_standard_columns();
create trigger b_keep_place before update on public.calendar_notes
  for each row execute function private.keep_calendar_place();
create trigger c_guard_review before insert or update on public.calendar_notes
  for each row execute function private.guard_review('calendar');
create trigger z_audit after insert or update or delete on public.calendar_notes
  for each row execute function private.audit_change('calendar');

-- -----------------------------------------------------------------------------
-- 5. Row-level security: members read, Calendar contributors add and edit, the admin
--    deletes.
-- -----------------------------------------------------------------------------

alter table public.calendar_entries enable row level security;
alter table public.calendar_notes   enable row level security;

create policy calendar_entries_select on public.calendar_entries for select to authenticated
  using ((select private.is_member()));
create policy calendar_entries_insert on public.calendar_entries for insert to authenticated
  with check ((select private.has_app_role('calendar', 'contributor')));
create policy calendar_entries_update on public.calendar_entries for update to authenticated
  using ((select private.has_app_role('calendar', 'contributor')))
  with check ((select private.has_app_role('calendar', 'contributor')));
create policy calendar_entries_delete on public.calendar_entries for delete to authenticated
  using ((select private.is_admin()));

create policy calendar_notes_select on public.calendar_notes for select to authenticated
  using ((select private.is_member()));
create policy calendar_notes_insert on public.calendar_notes for insert to authenticated
  with check ((select private.has_app_role('calendar', 'contributor')));
create policy calendar_notes_update on public.calendar_notes for update to authenticated
  using ((select private.has_app_role('calendar', 'contributor')))
  with check ((select private.has_app_role('calendar', 'contributor')));
create policy calendar_notes_delete on public.calendar_notes for delete to authenticated
  using ((select private.is_admin()));

-- -----------------------------------------------------------------------------
-- 6. Import: everything in one go, or nothing
-- -----------------------------------------------------------------------------

-- Adds the entries and comments of a spreadsheet. Runs with the rights of the person
-- calling it, so the policies above decide. Returns how many records were added.
create function public.import_calendar(p_entries jsonb, p_notes jsonb default '[]')
returns integer
language plpgsql security invoker set search_path = ''
as $$
declare
  added integer;
  notes integer;
begin
  insert into public.calendar_entries (project_id, year, quarter, last_quarter, sampler, archive, status)
  select e.project_id, e.year, e.quarter, e.last_quarter, e.sampler, coalesce(e.archive, false), e.status
  from jsonb_populate_recordset(null::public.calendar_entries, p_entries) e;
  get diagnostics added = row_count;
  insert into public.calendar_notes (project_id, year, note)
  select n.project_id, n.year, n.note
  from jsonb_populate_recordset(null::public.calendar_notes, p_notes) n;
  get diagnostics notes = row_count;
  return added + notes;
end;
$$;
revoke all on function public.import_calendar(jsonb, jsonb) from public, anon;
grant execute on function public.import_calendar(jsonb, jsonb) to authenticated;

-- -----------------------------------------------------------------------------
-- 7. Grants
-- -----------------------------------------------------------------------------

revoke all on public.calendar_entries, public.calendar_notes from anon, authenticated;
grant select, insert, update, delete on public.calendar_entries, public.calendar_notes to authenticated;
