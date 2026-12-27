-- =============================================================================
-- 20261226150000_sample_bank_app.sql
-- Affects: sample-bank (first version), sites (the code of a site with samples cannot
-- change), hub (Review page shows the new records).
--
--   1. samples: every sample, field blank and lab blank, with its code built by the
--      database and the dates written on its label.
--   2. sample_events: what happened to a sample (sent, received, moved, extracted...),
--      with the day, the person and the freezer. Never deleted from the app: taking one
--      back sets "removed".
--   3. sample_status: a view with each sample and what follows from its events: its
--      status, freezer and arrival. Nothing of that is stored, so it cannot drift.
--   4. New lists storage_place and not_received_reason.
--   5. Approval in the Sample Bank: routine work never waits. For contributors, only new
--      samples and changes to something already recorded do. needs_approval() now also
--      gets the record as it was before; for every other table the answer is the same.
--   6. save_parcel(), change_answer() and take_back(): several changes in one go, or
--      none of them.
--
-- No samples are added here: they are entered in the app.
-- New tables get no privileges by default, so section 9 grants them.
--
-- Never edit this file once it has been applied; add a new migration instead.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Lists
-- -----------------------------------------------------------------------------

insert into public.vocab (list, code, label, description, sort_order) values
  ('storage_place', '22',       'Freezer 22',    null, 10),
  ('storage_place', '23',       'Freezer 23',    null, 20),
  ('storage_place', '24',       'Freezer 24',    null, 30),
  ('storage_place', '3',        'Freezer 3',     null, 40),
  ('storage_place', '4',        'Freezer 4',     null, 50),
  ('storage_place', '5',        'Freezer 5',     null, 60),
  ('storage_place', '6',        'Freezer 6',     null, 70),
  ('storage_place', '7',        'Freezer 7',     null, 80),
  ('storage_place', '8',        'Freezer 8',     null, 90),
  ('storage_place', 'C-B-4',    'Freezer C-B-4', null, 100),
  ('storage_place', 'G1',       'Freezer G1',    null, 110),
  ('storage_place', 'Fridge 3', 'Fridge 3',      null, 120),
  ('not_received_reason', 'not_in_parcel',   'Not in the parcel', null, 10),
  ('not_received_reason', 'not_deployed',    'Not deployed',      null, 20),
  ('not_received_reason', 'lost_at_site',    'Lost at the site',  null, 30),
  ('not_received_reason', 'lost_in_transit', 'Lost in transit',   null, 40),
  ('not_received_reason', 'jar_broken',      'Jar broken',        null, 50)
on conflict do nothing;

-- -----------------------------------------------------------------------------
-- 2. Tables
-- -----------------------------------------------------------------------------

create table public.samples (
  id              uuid primary key default gen_random_uuid(),
  project_id      uuid not null references public.projects (id),
  kind            text not null default 'sample' check (kind in ('sample', 'field_blank', 'lab_blank')),
  site_id         uuid references public.sites (id),
  year            integer not null check (year between 1990 and 2100),
  quarter         integer check (quarter between 1 and 4),
  extraction_date date,
  sampler         text not null,
  replicate       text check (replicate ~ '^[A-Z]$'),
  sample_code     text not null unique,
  deployed_on     date,
  deployed_time   time,
  retrieved_on    date,
  retrieved_time  time,
  notes           text check (btrim(notes) <> ''),
  needs_review    boolean not null default false,
  created_at      timestamptz not null default now(),
  created_by      uuid references public.people (id),
  updated_at      timestamptz not null default now(),
  updated_by      uuid references public.people (id),
  -- A lab blank belongs to a day of extraction; everything else to a site and quarter.
  constraint samples_shape_check check (
    case when kind = 'lab_blank'
      then site_id is null and quarter is null and extraction_date is not null
      else site_id is not null and quarter is not null and extraction_date is null
    end)
);
-- No letter and the letter A are the same place, so both cannot exist side by side.
create unique index samples_place_key on public.samples
  (site_id, year, quarter, sampler, kind, coalesce(replicate, 'A')) where kind <> 'lab_blank';
create unique index samples_lab_blank_key on public.samples
  (project_id, extraction_date, sampler, coalesce(replicate, 'A')) where kind = 'lab_blank';
create index samples_year_idx on public.samples (project_id, year);

comment on table public.samples is 'Samples, field blanks and lab blanks. What happened to each is in sample_events; status and freezer are worked out in the view sample_status. Contributors'' new samples, and their changes to recorded values, are marked as pending. Owner app: sample-bank.';
comment on column public.samples.id is 'Internal key; other apps link to it, so codes can be corrected.';
comment on column public.samples.project_id is 'Network or project the sample belongs to; the same as its site''s.';
comment on column public.samples.kind is 'sample, field_blank or lab_blank.';
comment on column public.samples.site_id is 'Sampling site; empty for lab blanks.';
comment on column public.samples.year is 'Calendar year of deployment. For a lab blank, the year of extraction.';
comment on column public.samples.quarter is 'Quarter of deployment, 1 to 4 (1 = January to March). A field blank without a known quarter gets the first quarter sampled.';
comment on column public.samples.extraction_date is 'Only for lab blanks: first day of the extraction it belongs to.';
comment on column public.samples.sampler is 'Vocabulary list sampler_media (PUF, SIP, PUFmetal, PDMS).';
comment on column public.samples.replicate is 'Letter when there are several of the same (A, B...); empty for a single one.';
comment on column public.samples.sample_code is 'Code of the sample (GAPS_AF04_Q1_2021_PUF, GAPS_FB_AF04_Q2_2021_PUF, GAPS_LB_20240913_PUF). Always built by the database.';
comment on column public.samples.deployed_on is 'Day of deployment, as written on the label.';
comment on column public.samples.deployed_time is 'Time of deployment, local to the site.';
comment on column public.samples.retrieved_on is 'Day of retrieval, as written on the label. Sampling days are worked out.';
comment on column public.samples.retrieved_time is 'Time of retrieval, local to the site.';
comment on column public.samples.notes is 'Comment: state of the jar and disk, weather, what the label says.';
comment on column public.samples.needs_review is 'True while a contributor''s change waits for approval. Kept by the database.';
comment on column public.samples.created_at is 'Set by the database.';
comment on column public.samples.created_by is 'Set by the database.';
comment on column public.samples.updated_at is 'Set by the database.';
comment on column public.samples.updated_by is 'Set by the database.';

create table public.sample_events (
  id           uuid primary key default gen_random_uuid(),
  sample_id    uuid not null references public.samples (id) on delete cascade,
  seq          bigint generated always as identity,
  event        text not null check (event in
                 ('sent', 'received', 'not_received', 'moved', 'portion_taken', 'extracted', 'shipped', 'archived')),
  happened_on  date,
  person_id    uuid references public.people (id),
  place        text,
  reason       text,
  detail       text check (btrim(detail) <> ''),
  removed      boolean not null default false,
  needs_review boolean not null default false,
  created_at   timestamptz not null default now(),
  created_by   uuid references public.people (id),
  updated_at   timestamptz not null default now(),
  updated_by   uuid references public.people (id),
  constraint sample_events_place_check check (
    case event when 'moved' then place is not null
               when 'received' then true when 'archived' then true
               else place is null end),
  constraint sample_events_reason_check check (reason is null or event = 'not_received')
);
create index sample_events_sample_idx on public.sample_events (sample_id, seq desc) where not removed;

comment on table public.sample_events is 'What happened to each sample, in the order it was recorded. The last one that changes the status gives the status. Contributors'' changes to other people''s events are marked as pending. Owner app: sample-bank.';
comment on column public.sample_events.id is 'Internal key.';
comment on column public.sample_events.sample_id is 'The sample.';
comment on column public.sample_events.seq is 'Order in which events were recorded.';
comment on column public.sample_events.event is 'sent (to the site), received, not_received, moved, portion_taken, extracted, shipped or archived. Moving and taking a portion do not change the status.';
comment on column public.sample_events.happened_on is 'Day it happened; empty when not known.';
comment on column public.sample_events.person_id is 'Who did it; the person who records it unless said otherwise.';
comment on column public.sample_events.place is 'Vocabulary list storage_place: where the sample was put (received, moved, archived).';
comment on column public.sample_events.reason is 'Vocabulary list not_received_reason; only for not_received.';
comment on column public.sample_events.detail is 'To whom it was shipped, what a portion is for, or what is known about a missing sample.';
comment on column public.sample_events.removed is 'True when it was taken back, because it was recorded by mistake.';
comment on column public.sample_events.needs_review is 'True while a contributor''s change waits for approval. Kept by the database.';
comment on column public.sample_events.created_at is 'Set by the database.';
comment on column public.sample_events.created_by is 'Set by the database.';
comment on column public.sample_events.updated_at is 'Set by the database.';
comment on column public.sample_events.updated_by is 'Set by the database.';

-- -----------------------------------------------------------------------------
-- 3. Each sample with what follows from its events
-- -----------------------------------------------------------------------------

-- Runs with the rights of the person asking (security_invoker), so the policies of
-- the two tables apply.
create view public.sample_status with (security_invoker = true) as
select s.*,
       coalesce(st.event, 'planned') as status,
       st.happened_on as status_on,
       st.reason as status_reason,
       st.detail as status_detail,
       rec.id as received_event_id,
       rec.happened_on as received_on,
       pl.place,
       exists (select 1 from public.sample_events e where e.sample_id = s.id and e.needs_review) as event_needs_review
from public.samples s
left join lateral (
  select e.event, e.happened_on, e.reason, e.detail
  from public.sample_events e
  where e.sample_id = s.id and not e.removed and e.event not in ('moved', 'portion_taken')
  order by e.seq desc limit 1
) st on true
left join lateral (
  select e.id, e.happened_on
  from public.sample_events e
  where e.sample_id = s.id and not e.removed and e.event = 'received'
    and st.event not in ('sent', 'not_received')
  order by e.seq desc limit 1
) rec on true
left join lateral (
  -- Extracting, shipping or missing a sample takes it out of its freezer.
  select e.place
  from public.sample_events e
  where e.sample_id = s.id and not e.removed
    and (e.place is not null or e.event in ('sent', 'not_received', 'extracted', 'shipped'))
    -- Something that is not here has no freezer, also when its arrival was taken back.
    and (s.kind = 'lab_blank' or st.event not in ('sent', 'not_received'))
  order by e.seq desc limit 1
) pl on true;

comment on view public.sample_status is 'Every sample with its status, freezer and arrival, worked out from sample_events. All the columns of samples, and these:';
comment on column public.sample_status.status is 'planned (nothing happened yet), sent, received (in the lab), not_received, extracted, shipped or archived: the last event that changes the status.';
comment on column public.sample_status.status_on is 'Day of that event.';
comment on column public.sample_status.status_reason is 'Why it was not received.';
comment on column public.sample_status.status_detail is 'What else that event says.';
comment on column public.sample_status.received_event_id is 'The event of its arrival, for samples that arrived.';
comment on column public.sample_status.received_on is 'Day of its arrival.';
comment on column public.sample_status.place is 'Where it is now; empty when it was extracted, shipped or never came.';
comment on column public.sample_status.event_needs_review is 'True while a change to one of its events waits for approval.';

-- -----------------------------------------------------------------------------
-- 4. Rules of this app
-- -----------------------------------------------------------------------------

-- Builds the code. Codes are never typed, so they always match the rest of the record.
create function private.prepare_sample()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  proj text := (select p.code from public.projects p where p.id = new.project_id);
  st public.sites;
begin
  if new.kind = 'lab_blank' then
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
revoke all on function private.prepare_sample() from public, anon;

-- Who did it, and what an event is about, which never changes.
create function private.prepare_sample_event()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.person_id := coalesce(new.person_id, private.current_person_id());
  elsif (new.sample_id, new.event) is distinct from (old.sample_id, old.event) then
    raise exception 'What an event is about cannot change. Take it back and record another one.' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function private.prepare_sample_event() from public, anon;

-- Sample codes contain the code of the site, and are written on jars.
create function private.guard_site_code()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.site_code is distinct from old.site_code
     and exists (select 1 from public.samples s where s.site_id = old.id) then
    raise exception 'The code of a site cannot change once it has samples, because their codes are made from it.'
      using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function private.guard_site_code() from public, anon;

-- After b_prepare_site, which builds the code of the site.
create trigger c_guard_code before update on public.sites
  for each row execute function private.guard_site_code();

-- -----------------------------------------------------------------------------
-- 5. When a change needs approval
-- -----------------------------------------------------------------------------

drop function private.needs_approval(text, text, jsonb);

-- True when a change by the signed-in person has to wait for approval. People below
-- editor always wait, except:
--   Calendar     only years that are over count (the lab is in Toronto, so that is where
--                the year ends);
--   Sample Bank  recording what happened to a sample, filling in what was blank and
--                comments never wait. New samples do, and so does changing something that
--                is recorded, unless the same person entered it in the last 24 hours and
--                nothing about the record is waiting: that is correcting one's own typing.
-- p_old is the record before the change; empty for a new one.
create function private.needs_approval(p_app text, p_table text, p_record jsonb, p_old jsonb)
returns boolean
language plpgsql stable security definer set search_path = ''
as $$
declare
  me uuid := private.current_person_id();
  recorded text[];
begin
  if private.has_app_role(p_app, 'editor') then
    return false;
  end if;
  if p_table in ('calendar_entries', 'calendar_notes') then
    return (p_record ->> 'year')::integer < extract(year from now() at time zone 'America/Toronto');
  end if;
  if p_table not in ('samples', 'sample_events') then
    return true;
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
revoke all on function private.needs_approval(text, text, jsonb, jsonb) from public, anon;

-- As before, but passes on the record as it was.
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
      (tg_op = 'INSERT' or (to_jsonb(new) - book) is distinct from (to_jsonb(old) - book))
      and private.needs_approval(tg_argv[0], tg_table_name, to_jsonb(new),
                                 case when tg_op = 'UPDATE' then to_jsonb(old) end)
    );
  return new;
end;
$$;

-- As before, but passes on the record as it was.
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
     and private.needs_approval(tg_argv[0], tg_table_name, new_j, old_j) then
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

-- -----------------------------------------------------------------------------
-- 6. Standard triggers (run in alphabetical order)
-- -----------------------------------------------------------------------------

create trigger a_standard_columns before insert or update on public.samples
  for each row execute function private.set_standard_columns();
create trigger b_check_vocab before insert or update on public.samples
  for each row execute function private.check_vocab('sampler:sampler_media');
create trigger b_prepare_sample before insert or update on public.samples
  for each row execute function private.prepare_sample();
create trigger c_guard_review before insert or update on public.samples
  for each row execute function private.guard_review('sample-bank');
create trigger z_audit after insert or update or delete on public.samples
  for each row execute function private.audit_change('sample-bank');

create trigger a_standard_columns before insert or update on public.sample_events
  for each row execute function private.set_standard_columns();
create trigger b_check_vocab before insert or update on public.sample_events
  for each row execute function private.check_vocab('place:storage_place', 'reason:not_received_reason');
create trigger b_prepare_sample_event before insert or update on public.sample_events
  for each row execute function private.prepare_sample_event();
create trigger c_guard_review before insert or update on public.sample_events
  for each row execute function private.guard_review('sample-bank');
create trigger z_audit after insert or update or delete on public.sample_events
  for each row execute function private.audit_change('sample-bank');

-- -----------------------------------------------------------------------------
-- 7. Row-level security: members read, Sample Bank contributors add and edit. The
--    admin deletes; so may the person who just added a sample by mistake, for a day
--    and as long as nobody else has recorded anything about it.
-- -----------------------------------------------------------------------------

alter table public.samples       enable row level security;
alter table public.sample_events enable row level security;

create policy samples_select on public.samples for select to authenticated
  using ((select private.is_member()));
create policy samples_insert on public.samples for insert to authenticated
  with check ((select private.has_app_role('sample-bank', 'contributor')));
create policy samples_update on public.samples for update to authenticated
  using ((select private.has_app_role('sample-bank', 'contributor')))
  with check ((select private.has_app_role('sample-bank', 'contributor')));
create policy samples_delete on public.samples for delete to authenticated
  using (
    (select private.is_admin())
    or (
      (select private.has_app_role('sample-bank', 'contributor'))
      and created_by = (select private.current_person_id())
      and created_at > now() - interval '1 day'
      and not exists (
        select 1 from public.sample_events e
        where e.sample_id = samples.id and e.created_by is distinct from samples.created_by
      )
    )
  );

create policy sample_events_select on public.sample_events for select to authenticated
  using ((select private.is_member()));
create policy sample_events_insert on public.sample_events for insert to authenticated
  with check ((select private.has_app_role('sample-bank', 'contributor')));
create policy sample_events_update on public.sample_events for update to authenticated
  using ((select private.has_app_role('sample-bank', 'contributor')))
  with check ((select private.has_app_role('sample-bank', 'contributor')));
create policy sample_events_delete on public.sample_events for delete to authenticated
  using ((select private.is_admin()));

-- -----------------------------------------------------------------------------
-- 8. Several changes in one go, or none. All run with the rights of the person
--    calling them, so the policies above decide.
-- -----------------------------------------------------------------------------

-- Saves a parcel: for each sample its dates and comment, and that it was received (or
-- not). An item without an id is a sample nobody expected, and is added. Returns the keys
-- of what was added, so that it can be taken back.
create function public.save_parcel(p_items jsonb, p_on date, p_person uuid default null)
returns jsonb
language plpgsql security invoker set search_path = ''
as $$
declare
  item jsonb;
  sample uuid;
  event_id uuid;
  added uuid[] := '{}';
  events uuid[] := '{}';
begin
  for item in select value from jsonb_array_elements(p_items) loop
    if item ? 'id' then
      sample := (item ->> 'id')::uuid;
      -- The day it was loaded is part of the condition, so that two people entering the
      -- same parcel never record it twice.
      update public.samples t
         set (deployed_on, deployed_time, retrieved_on, retrieved_time, notes) =
             (select r.deployed_on, r.deployed_time, r.retrieved_on, r.retrieved_time, r.notes
              from jsonb_populate_record(t, item) r)
       where t.id = sample and t.updated_at = (item ->> 'updated_at')::timestamptz;
      if not found or (select v.status from public.sample_status v where v.id = sample)
                      not in ('planned', 'sent', 'not_received') then
        raise exception 'Someone else changed a sample of this parcel meanwhile, or you may not change it. Reload the page and check it.'
          using errcode = 'HH410';
      end if;
    else
      insert into public.samples (project_id, kind, site_id, year, quarter, sampler, replicate,
                                  deployed_on, deployed_time, retrieved_on, retrieved_time, notes)
      select r.project_id, r.kind, r.site_id, r.year, r.quarter, r.sampler, r.replicate,
             r.deployed_on, r.deployed_time, r.retrieved_on, r.retrieved_time, r.notes
      from jsonb_populate_record(null::public.samples, item) r
      returning id into sample;
      added := added || sample;
    end if;

    insert into public.sample_events (sample_id, event, happened_on, person_id, place, reason, detail)
    values (sample, item ->> 'event', p_on, p_person, item ->> 'place', item ->> 'reason', item ->> 'detail')
    returning id into event_id;
    events := events || event_id;
  end loop;
  return jsonb_build_object('added', to_jsonb(added), 'events', to_jsonb(events));
end;
$$;

-- Corrects whether a sample arrived: from received to not_received, the other way round,
-- or to no answer at all (p_answer empty). p_was is the answer as shown on the screen.
-- The old answer is taken back. Only a "not received" that somebody recorded earlier
-- stays in the history when the sample arrives after all, because it was true then.
-- With p_again, an arrival that this "not received" replaced comes back as it was, with
-- its day and freezer: Y, N, Y changes nothing.
-- Returns the keys of both, so that it can be undone.
create function public.change_answer(p_sample uuid, p_was text, p_answer text default null, p_on date default null,
                                     p_person uuid default null, p_place text default null,
                                     p_reason text default null, p_detail text default null,
                                     p_again boolean default false)
returns jsonb
language plpgsql security invoker set search_path = ''
as $$
declare
  answer public.sample_events;
  added uuid;
begin
  if p_was not in ('received', 'not_received') or p_answer not in ('received', 'not_received') or p_answer = p_was then
    raise exception 'A sample was either received or not received.' using errcode = '22023';
  end if;
  select * into answer
  from public.sample_events e
  where e.sample_id = p_sample and not e.removed and e.event not in ('moved', 'portion_taken')
  order by e.seq desc limit 1
  for update;
  if answer.event is distinct from p_was then
    raise exception 'Someone else changed this sample meanwhile, or you may not change it. Reload the page and check it.'
      using errcode = 'HH410';
  end if;

  if p_again and p_answer = 'received' then
    -- Both were saved in one go, so at the same moment.
    select e.id into added
    from public.sample_events e
    where e.sample_id = p_sample and e.removed and e.event = 'received' and e.updated_at = answer.created_at
    order by e.seq desc limit 1;
    if added is not null then
      update public.sample_events set removed = true where id = answer.id;
      update public.sample_events set removed = false where id = added;
      return jsonb_build_object('removed', answer.id, 'added', added, 'again', true);
    end if;
  end if;

  if p_answer = 'received'
     and (answer.created_by is distinct from private.current_person_id() or answer.created_at < now() - interval '1 day') then
    answer.id := null;
  else
    update public.sample_events set removed = true where id = answer.id;
  end if;
  if p_answer is not null then
    insert into public.sample_events (sample_id, event, happened_on, person_id, place, reason, detail)
    values (p_sample, p_answer, p_on, p_person, p_place, p_reason, p_detail)
    returning id into added;
  end if;
  return jsonb_build_object('removed', answer.id, 'added', added);
end;
$$;

-- Undoes what was just done: takes events back, puts values of samples back (only the
-- ones given), removes samples added by mistake, and restores events that were taken back.
create function public.take_back(p_events uuid[] default '{}', p_samples jsonb default '[]', p_added uuid[] default '{}',
                                 p_restored uuid[] default '{}')
returns void
language plpgsql security invoker set search_path = ''
as $$
declare
  item jsonb;
  gone integer;
begin
  delete from public.samples where id = any (p_added);
  get diagnostics gone = row_count;
  if gone <> cardinality(p_added) then
    raise exception 'Some of these samples are in use already, so nothing was undone.' using errcode = '42501';
  end if;
  update public.sample_events set removed = true where id = any (p_events) and not removed;
  update public.sample_events set removed = false where id = any (p_restored) and removed;
  for item in select value from jsonb_array_elements(p_samples) loop
    update public.samples t
       set (replicate, deployed_on, deployed_time, retrieved_on, retrieved_time, notes) =
           (select r.replicate, r.deployed_on, r.deployed_time, r.retrieved_on, r.retrieved_time, r.notes
            from jsonb_populate_record(t, item) r)
     where t.id = (item ->> 'id')::uuid;
  end loop;
end;
$$;

revoke all on function public.save_parcel(jsonb, date, uuid) from public, anon;
revoke all on function public.change_answer(uuid, text, text, date, uuid, text, text, text, boolean) from public, anon;
revoke all on function public.take_back(uuid[], jsonb, uuid[], uuid[]) from public, anon;
grant execute on function public.save_parcel(jsonb, date, uuid) to authenticated;
grant execute on function public.change_answer(uuid, text, text, date, uuid, text, text, text, boolean) to authenticated;
grant execute on function public.take_back(uuid[], jsonb, uuid[], uuid[]) to authenticated;

-- -----------------------------------------------------------------------------
-- 9. Grants
-- -----------------------------------------------------------------------------

revoke all on public.samples, public.sample_events, public.sample_status from anon, authenticated;
grant select, insert, update, delete on public.samples, public.sample_events to authenticated;
grant select on public.sample_status to authenticated;
