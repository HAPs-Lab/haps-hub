-- =============================================================================
-- 20261215120000_foundation.sql
-- Affects: hub, core (and every later app, which builds on these tables).
--
-- Foundation of the HAPs Hub database:
--   * people, apps, app_roles, hub_admin, projects, vocab, audit_log
--   * standard columns (created/updated at/by) kept by the database
--   * full history of every change, "Needs review" markers on locked records,
--     admin approval and rollback
--   * row-level security on every table; anonymous users get nothing
--   * the first (and only) existing login becomes the Hub admin
--
-- Never edit this file once it has been applied; add a new migration instead.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 0. Privileges: nothing for anonymous users, now or in future tables.
-- -----------------------------------------------------------------------------

-- Internal helpers live in a schema that the API does not expose.
create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

-- Future tables, sequences and functions created by migrations (run as postgres)
-- grant nothing to anonymous users. A later migration that makes a table public
-- (the Air Volume Calculator) must grant it explicitly.
alter default privileges for role postgres in schema public revoke all on tables from anon;
alter default privileges for role postgres in schema public revoke all on sequences from anon;
alter default privileges for role postgres in schema public revoke execute on functions from anon, public;
alter default privileges for role postgres in schema private revoke execute on functions from anon, public;

-- -----------------------------------------------------------------------------
-- 1. Tables
-- -----------------------------------------------------------------------------

create table public.people (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid unique references auth.users (id) on delete set null,
  full_name   text not null check (btrim(full_name) <> ''),
  initials    text unique check (initials ~ '^[A-Z]{1,4}$'),
  email       text check (email is null or email ~ '^[^@\s]+@[^@\s]+$'),
  kind        text not null default 'lab_member',
  affiliation text,
  phone       text,
  active      boolean not null default true,
  notes       text,
  created_at  timestamptz not null default now(),
  created_by  uuid references public.people (id),
  updated_at  timestamptz not null default now(),
  updated_by  uuid references public.people (id)
);
create unique index people_email_key on public.people (lower(email)) where email is not null;

comment on table public.people is 'Everyone the Hub knows: lab members, students, visitors, site contacts and partners, with or without a login. Owner app: people.';
comment on column public.people.id is 'Internal key; never shown or typed.';
comment on column public.people.user_id is 'The login (Supabase auth user) of this person; empty for people who never sign in, such as site operators. Only the admin can change it.';
comment on column public.people.full_name is 'Name as it should appear in lists.';
comment on column public.people.initials is 'Unique initials, 1 to 4 capital letters (e.g. RP); the same initials start this person''s standard codes.';
comment on column public.people.email is 'Contact email; a new login with the same email is linked to this person automatically.';
comment on column public.people.kind is 'Vocabulary list person_kind (lab member, student, visitor, site contact, partner).';
comment on column public.people.affiliation is 'Institution or organisation.';
comment on column public.people.phone is 'Contact telephone, visible to everyone with access.';
comment on column public.people.active is 'False when the person has left; inactive people cannot sign in to the data.';
comment on column public.people.notes is 'Free notes.';
comment on column public.people.created_at is 'When the record was created (set by the database).';
comment on column public.people.created_by is 'Who created the record (set by the database).';
comment on column public.people.updated_at is 'When the record was last changed (set by the database).';
comment on column public.people.updated_by is 'Who last changed the record (set by the database).';

create table public.apps (
  id           uuid primary key default gen_random_uuid(),
  key          text not null unique check (key ~ '^[a-z][a-z0-9-]*$'),
  name         text not null,
  description  text,
  path         text check (path is null or path ~ '^[a-z0-9-]*$'),
  external_url text check (external_url is null or external_url ~ '^https://'),
  status       text not null default 'planned' check (status in ('planned', 'live', 'retired')),
  is_public    boolean not null default false,
  sort_order   integer not null default 0,
  created_at   timestamptz not null default now(),
  created_by   uuid references public.people (id),
  updated_at   timestamptz not null default now(),
  updated_by   uuid references public.people (id)
);

comment on table public.apps is 'The apps of the Hub, for the landing-page tiles and for per-app roles. Owner app: hub (admin only).';
comment on column public.apps.id is 'Internal key.';
comment on column public.apps.key is 'Short app key used in roles and URLs (e.g. sample-bank).';
comment on column public.apps.name is 'Name shown on the tile.';
comment on column public.apps.description is 'One line shown on the tile.';
comment on column public.apps.path is 'Folder of the app under /haps-hub/ (empty for the Hub itself).';
comment on column public.apps.external_url is 'Full address for apps hosted elsewhere (GAPS Globe).';
comment on column public.apps.status is 'planned (tile shows "Coming soon"), live, or retired.';
comment on column public.apps.is_public is 'True when the app works without signing in (Air Volume Calculator, GAPS Globe).';
comment on column public.apps.sort_order is 'Order of the tiles.';
comment on column public.apps.created_at is 'Set by the database.';
comment on column public.apps.created_by is 'Set by the database.';
comment on column public.apps.updated_at is 'Set by the database.';
comment on column public.apps.updated_by is 'Set by the database.';

create table public.app_roles (
  id         uuid primary key default gen_random_uuid(),
  person_id  uuid not null references public.people (id) on delete cascade,
  app        text not null references public.apps (key) on update cascade,
  role       text not null check (role in ('viewer', 'editor')),
  created_at timestamptz not null default now(),
  created_by uuid references public.people (id),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.people (id),
  unique (person_id, app)
);

comment on table public.app_roles is 'Role of a person in one app: viewer (see, search, export) or editor (also add and edit). Only the admin gives roles. Owner app: people.';
comment on column public.app_roles.id is 'Internal key.';
comment on column public.app_roles.person_id is 'The person.';
comment on column public.app_roles.app is 'The app key.';
comment on column public.app_roles.role is 'viewer or editor.';
comment on column public.app_roles.created_at is 'Set by the database.';
comment on column public.app_roles.created_by is 'Set by the database.';
comment on column public.app_roles.updated_at is 'Set by the database.';
comment on column public.app_roles.updated_by is 'Set by the database.';

create table public.hub_admin (
  id         uuid primary key default gen_random_uuid(),
  singleton  boolean not null default true unique check (singleton),
  person_id  uuid not null references public.people (id),
  created_at timestamptz not null default now(),
  created_by uuid references public.people (id),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.people (id)
);

comment on table public.hub_admin is 'The single Hub-wide admin (one row). Handing over = the admin changes person_id. Owner app: people.';
comment on column public.hub_admin.id is 'Internal key.';
comment on column public.hub_admin.singleton is 'Always true; guarantees there is only one row.';
comment on column public.hub_admin.person_id is 'The admin; must be an active person with a login.';
comment on column public.hub_admin.created_at is 'Set by the database.';
comment on column public.hub_admin.created_by is 'Set by the database.';
comment on column public.hub_admin.updated_at is 'Set by the database.';
comment on column public.hub_admin.updated_by is 'Set by the database.';

create table public.projects (
  id             uuid primary key default gen_random_uuid(),
  code           text not null unique check (code ~ '^[A-Z0-9][A-Z0-9-]*$'),
  name           text not null,
  kind           text not null default 'project' check (kind in ('network', 'project')),
  start_year     integer check (start_year between 1950 and 2100),
  lead_person_id uuid references public.people (id),
  description    text,
  active         boolean not null default true,
  is_locked      boolean not null default true,
  needs_review   boolean not null default false,
  created_at     timestamptz not null default now(),
  created_by     uuid references public.people (id),
  updated_at     timestamptz not null default now(),
  updated_by     uuid references public.people (id)
);

comment on table public.projects is 'Sampling networks and projects (GAPS, GAPS-MC; later others). Locked once saved: editors'' changes are marked "Needs review". Owner app: sites.';
comment on column public.projects.id is 'Internal key.';
comment on column public.projects.code is 'Short uppercase code used in site and sample codes (GAPS, GAPS-MC).';
comment on column public.projects.name is 'Full name.';
comment on column public.projects.kind is 'network (long-running, e.g. GAPS) or project (a study).';
comment on column public.projects.start_year is 'First year; network year = year - start_year + 1 (GAPS 2026 is Y22).';
comment on column public.projects.lead_person_id is 'Lead person.';
comment on column public.projects.description is 'Short description.';
comment on column public.projects.active is 'False when the project has ended.';
comment on column public.projects.is_locked is 'Locked records keep saving edits, but each non-admin edit is marked for review.';
comment on column public.projects.needs_review is 'True after a non-admin edit to a locked record, until the admin approves or rolls back.';
comment on column public.projects.created_at is 'Set by the database.';
comment on column public.projects.created_by is 'Set by the database.';
comment on column public.projects.updated_at is 'Set by the database.';
comment on column public.projects.updated_by is 'Set by the database.';

create table public.vocab (
  id          uuid primary key default gen_random_uuid(),
  list        text not null check (list ~ '^[a-z][a-z0-9_]*$'),
  code        text not null check (btrim(code) <> ''),
  label       text not null,
  description text,
  sort_order  integer not null default 0,
  project_id  uuid references public.projects (id),
  active      boolean not null default true,
  created_at  timestamptz not null default now(),
  created_by  uuid references public.people (id),
  updated_at  timestamptz not null default now(),
  updated_by  uuid references public.people (id),
  constraint vocab_list_project_code_key unique nulls not distinct (list, project_id, code)
);

comment on table public.vocab is 'Every controlled list (regions, site types, sampler media...). A list can be shared (project empty) or belong to one project. Edited by the admin only. Owner app: people.';
comment on column public.vocab.id is 'Internal key.';
comment on column public.vocab.list is 'Name of the list (e.g. region, site_type).';
comment on column public.vocab.code is 'Stored value (e.g. AF, BG, PUF).';
comment on column public.vocab.label is 'Text shown to people.';
comment on column public.vocab.description is 'Meaning, when the label is not enough.';
comment on column public.vocab.sort_order is 'Order in pick lists.';
comment on column public.vocab.project_id is 'Project the entry belongs to; empty for lists shared by all projects.';
comment on column public.vocab.active is 'Inactive entries stay on old records but cannot be picked for new ones.';
comment on column public.vocab.created_at is 'Set by the database.';
comment on column public.vocab.created_by is 'Set by the database.';
comment on column public.vocab.updated_at is 'Set by the database.';
comment on column public.vocab.updated_by is 'Set by the database.';

create table public.audit_log (
  id              bigint generated always as identity primary key,
  app             text references public.apps (key) on update cascade,
  table_name      text not null,
  record_id       uuid not null,
  action          text not null check (action in ('insert', 'update', 'delete')),
  old_values      jsonb,
  new_values      jsonb,
  changed_columns text[],
  changed_by      uuid references public.people (id),
  changed_at      timestamptz not null default now(),
  review_status   text not null default 'not_needed'
                  check (review_status in ('not_needed', 'needs_review', 'approved', 'rolled_back')),
  reviewed_by     uuid references public.people (id),
  reviewed_at     timestamptz,
  review_note     text
);
create index audit_log_record_idx on public.audit_log (table_name, record_id, changed_at desc);
create index audit_log_needs_review_idx on public.audit_log (changed_at) where review_status = 'needs_review';

comment on table public.audit_log is 'History of every insert, edit and delete in the Hub, written by the database itself. Nobody can edit it; only the admin''s approve and rollback actions update the review columns.';
comment on column public.audit_log.id is 'Sequential number of the change.';
comment on column public.audit_log.app is 'App that owns the changed table; decides who may read the entry.';
comment on column public.audit_log.table_name is 'Changed table.';
comment on column public.audit_log.record_id is 'Internal key of the changed record.';
comment on column public.audit_log.action is 'insert, update or delete.';
comment on column public.audit_log.old_values is 'The whole record before the change (empty for inserts).';
comment on column public.audit_log.new_values is 'The whole record after the change (empty for deletes).';
comment on column public.audit_log.changed_columns is 'Columns that changed (updates only).';
comment on column public.audit_log.changed_by is 'Person who made the change (empty for system changes such as migrations).';
comment on column public.audit_log.changed_at is 'When the change was made.';
comment on column public.audit_log.review_status is 'not_needed, needs_review (non-admin edit of a locked record), approved, or rolled_back.';
comment on column public.audit_log.reviewed_by is 'Admin who approved or rolled back.';
comment on column public.audit_log.reviewed_at is 'When it was reviewed.';
comment on column public.audit_log.review_note is 'Optional note from the admin.';

-- -----------------------------------------------------------------------------
-- 2. Helper functions (who is asking, and what may they do)
-- -----------------------------------------------------------------------------

-- The people record of the signed-in user, if active.
create function private.current_person_id()
returns uuid
language sql stable security definer set search_path = ''
as $$
  select p.id from public.people p
  where p.user_id = (select auth.uid()) and p.active
$$;

create function private.is_admin()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.hub_admin h
    join public.people p on p.id = h.person_id
    where p.user_id = (select auth.uid()) and p.active
  )
$$;

-- p_min_role 'viewer' accepts viewers and editors; 'editor' accepts editors only.
-- The admin passes every check.
create function private.has_app_role(p_app text, p_min_role text default 'viewer')
returns boolean
language sql stable security definer set search_path = ''
as $$
  select private.is_admin() or exists (
    select 1 from public.app_roles r
    join public.people p on p.id = r.person_id
    where p.user_id = (select auth.uid()) and p.active
      and r.app = p_app
      and (p_min_role = 'viewer' or r.role = 'editor')
  )
$$;

-- Signed in, active, and with at least one role (or the admin).
create function private.is_member()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select private.is_admin() or exists (
    select 1 from public.app_roles r
    join public.people p on p.id = r.person_id
    where p.user_id = (select auth.uid()) and p.active
  )
$$;

-- True when the statement comes from a person through the API, as opposed to a
-- migration or the sign-in service. It reads the session's role setting, which
-- (unlike current_user) does not change inside security-definer functions.
create function private.is_api_call()
returns boolean
language sql stable set search_path = ''
as $$
  select coalesce(current_setting('role', true), 'none') in ('authenticated', 'anon')
$$;

grant execute on function private.current_person_id() to authenticated;
grant execute on function private.is_admin() to authenticated;
grant execute on function private.has_app_role(text, text) to authenticated;
grant execute on function private.is_member() to authenticated;
grant execute on function private.is_api_call() to authenticated;

-- -----------------------------------------------------------------------------
-- 3. Triggers kept by the database
-- -----------------------------------------------------------------------------

-- created_* and updated_* columns cannot be forged by the browser.
create function private.set_standard_columns()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.created_at := now();
    new.created_by := private.current_person_id();
  else
    if new.id is distinct from old.id then
      raise exception 'The internal key (id) of a record cannot change.' using errcode = '42501';
    end if;
    new.created_at := old.created_at;
    new.created_by := old.created_by;
  end if;
  new.updated_at := now();
  new.updated_by := private.current_person_id();
  return new;
end;
$$;

-- Checks coded columns against the vocab table.
-- Arguments: one or more 'column:list' pairs; add ':project_column' to use the
-- record's own project list (e.g. 'region:region:project_id').
create function private.check_vocab()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  spec text;
  parts text[];
  val text;
  proj uuid;
  rec_new jsonb := to_jsonb(new);
  rec_old jsonb := case when tg_op = 'UPDATE' then to_jsonb(old) else null end;
begin
  foreach spec in array tg_argv loop
    parts := string_to_array(spec, ':');
    val := rec_new ->> parts[1];
    continue when val is null;
    continue when tg_op = 'UPDATE'
      and val is not distinct from rec_old ->> parts[1]
      and (parts[3] is null or rec_new ->> parts[3] is not distinct from rec_old ->> parts[3]);
    proj := case when parts[3] is null then null else (rec_new ->> parts[3])::uuid end;
    if not exists (
      select 1 from public.vocab v
      where v.list = parts[2] and v.code = val and v.active
        and v.project_id is not distinct from proj
    ) then
      raise exception '"%" is not in the list "%"', val, parts[2] using errcode = '23514';
    end if;
  end loop;
  return new;
end;
$$;

-- Locking and review markers. Argument: 'on_save' locks a record as soon as it
-- is created. Only the admin can unlock or clear a marker; a non-admin edit of a
-- locked record saves at once and sets needs_review.
create function private.guard_review()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  -- Migrations and the admin are trusted; markers apply to other people's edits.
  admin boolean := private.is_admin() or not private.is_api_call();
  data_changed boolean;
begin
  if tg_op = 'INSERT' then
    if not admin then
      new.needs_review := false;
    end if;
    if tg_argv[0] = 'on_save' and not admin then
      new.is_locked := true;
    end if;
    return new;
  end if;

  if admin then
    return new;
  end if;

  new.is_locked := old.is_locked;
  data_changed := (to_jsonb(new) - array['updated_at', 'updated_by', 'needs_review', 'is_locked'])
              is distinct from (to_jsonb(old) - array['updated_at', 'updated_by', 'needs_review', 'is_locked']);
  new.needs_review := old.needs_review or (old.is_locked and data_changed);
  return new;
end;
$$;

-- Writes every change to audit_log. Argument: the app that owns the table.
create function private.audit_change()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  old_j jsonb := case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) else null end;
  new_j jsonb := case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) else null end;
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
    if (old_j ->> 'is_locked')::boolean is true and private.is_api_call() and not private.is_admin() then
      status := 'needs_review';
    end if;
  end if;

  insert into public.audit_log (app, table_name, record_id, action, old_values, new_values,
                                changed_columns, changed_by, review_status)
  values (tg_argv[0], tg_table_name, coalesce(new_j ->> 'id', old_j ->> 'id')::uuid,
          lower(tg_op), old_j, new_j, changed, private.current_person_id(), status);
  return null;
end;
$$;

-- People: only the admin links logins, and only the admin can change or remove
-- the admin's own record.
create function private.guard_people()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  admin_person uuid := (select person_id from public.hub_admin);
begin
  if not private.is_api_call() or private.is_admin() then
    return case when tg_op = 'DELETE' then old else new end;
  end if;
  if tg_op = 'INSERT' and new.user_id is not null then
    raise exception 'Only the admin can link a person to a login.' using errcode = '42501';
  end if;
  if tg_op = 'UPDATE' and new.user_id is distinct from old.user_id then
    raise exception 'Only the admin can link a person to a login.' using errcode = '42501';
  end if;
  if tg_op in ('UPDATE', 'DELETE') and old.id = admin_person then
    raise exception 'Only the admin can change the admin''s own record.' using errcode = '42501';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;

-- The admin must be an active person with a login.
create function private.check_hub_admin()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.people p
    where p.id = new.person_id and p.active and p.user_id is not null
  ) then
    raise exception 'The admin must be an active person with a login.' using errcode = '23514';
  end if;
  return new;
end;
$$;

-- Standard columns on every table.
create trigger a_standard_columns before insert or update on public.people
  for each row execute function private.set_standard_columns();
create trigger a_standard_columns before insert or update on public.apps
  for each row execute function private.set_standard_columns();
create trigger a_standard_columns before insert or update on public.app_roles
  for each row execute function private.set_standard_columns();
create trigger a_standard_columns before insert or update on public.hub_admin
  for each row execute function private.set_standard_columns();
create trigger a_standard_columns before insert or update on public.projects
  for each row execute function private.set_standard_columns();
create trigger a_standard_columns before insert or update on public.vocab
  for each row execute function private.set_standard_columns();

-- Guards and list checks.
create trigger b_guard_people before insert or update or delete on public.people
  for each row execute function private.guard_people();
create trigger b_check_vocab before insert or update on public.people
  for each row execute function private.check_vocab('kind:person_kind');
create trigger b_check_hub_admin before insert or update on public.hub_admin
  for each row execute function private.check_hub_admin();
create trigger b_guard_review before insert or update on public.projects
  for each row execute function private.guard_review('on_save');

-- History.
create trigger z_audit after insert or update or delete on public.people
  for each row execute function private.audit_change('people');
create trigger z_audit after insert or update or delete on public.apps
  for each row execute function private.audit_change('hub');
create trigger z_audit after insert or update or delete on public.app_roles
  for each row execute function private.audit_change('people');
create trigger z_audit after insert or update or delete on public.hub_admin
  for each row execute function private.audit_change('people');
create trigger z_audit after insert or update or delete on public.projects
  for each row execute function private.audit_change('sites');
create trigger z_audit after insert or update or delete on public.vocab
  for each row execute function private.audit_change('people');

-- New logins: link to an existing person with the same email, or create one.
-- Never blocks the admin from creating a login.
create function private.handle_new_auth_user()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  begin
    update public.people
       set user_id = new.id
     where user_id is null and email is not null and lower(email) = lower(new.email);
    if not found then
      insert into public.people (user_id, full_name, email, kind)
      values (
        new.id,
        coalesce(nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''), split_part(new.email, '@', 1)),
        new.email,
        'lab_member'
      )
      on conflict do nothing;
    end if;
  exception when others then
    raise warning 'Could not create a people record for login %: %', new.id, sqlerrm;
  end;
  return new;
end;
$$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.handle_new_auth_user();

-- -----------------------------------------------------------------------------
-- 4. Functions the apps call
-- -----------------------------------------------------------------------------

-- What the signed-in person may do: their record, admin flag and roles.
create function public.my_access()
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'person', (
      select jsonb_build_object('id', p.id, 'full_name', p.full_name,
                                'initials', p.initials, 'email', p.email)
      from public.people p
      where p.user_id = (select auth.uid()) and p.active
    ),
    'is_admin', private.is_admin(),
    'roles', coalesce((
      select jsonb_agg(jsonb_build_object('app', r.app, 'role', r.role) order by r.app)
      from public.app_roles r
      join public.people p on p.id = r.person_id
      where p.user_id = (select auth.uid()) and p.active
    ), '[]'::jsonb)
  )
$$;

-- Admin: accept every pending change on one record.
create function public.approve_review(p_table text, p_record_id uuid, p_note text default null)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not private.is_admin() then
    raise exception 'Only the admin can approve changes.' using errcode = '42501';
  end if;
  if not exists (
    select 1 from pg_catalog.pg_attribute a
    where a.attrelid = to_regclass(format('public.%I', p_table))
      and a.attname = 'needs_review' and not a.attisdropped
  ) then
    raise exception 'Table % has no review markers.', p_table using errcode = '22023';
  end if;

  execute format('update public.%I set needs_review = false where id = $1', p_table)
    using p_record_id;

  update public.audit_log
     set review_status = 'approved', reviewed_by = private.current_person_id(),
         reviewed_at = now(), review_note = p_note
   where table_name = p_table and record_id = p_record_id and review_status = 'needs_review';
end;
$$;

-- Admin: put a record back to its state before ('before') or after ('after') a
-- given change. Restores deleted records too. The rollback is itself recorded.
create function public.rollback_record(p_audit_id bigint, p_to text default 'before', p_note text default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  entry public.audit_log;
  snapshot jsonb;
  tbl regclass;
  cols text;
  exists_now boolean;
begin
  if not private.is_admin() then
    raise exception 'Only the admin can roll back changes.' using errcode = '42501';
  end if;
  if p_to not in ('before', 'after') then
    raise exception 'p_to must be before or after.' using errcode = '22023';
  end if;

  select * into entry from public.audit_log where id = p_audit_id;
  if not found then
    raise exception 'Change % not found.', p_audit_id using errcode = 'P0002';
  end if;

  snapshot := case when p_to = 'before' then entry.old_values else entry.new_values end;
  tbl := to_regclass(format('public.%I', entry.table_name));
  if tbl is null then
    raise exception 'Table % no longer exists.', entry.table_name using errcode = '42P01';
  end if;

  execute format('select exists (select 1 from %s where id = $1)', tbl)
    into exists_now using entry.record_id;

  if snapshot is null then
    -- Rolling back before an insert means removing the record.
    if exists_now then
      execute format('delete from %s where id = $1', tbl) using entry.record_id;
    end if;
  else
    -- Writable columns present in the snapshot, except those the database keeps.
    select string_agg(format('%I', a.attname), ', ' order by a.attnum) into cols
    from pg_catalog.pg_attribute a
    where a.attrelid = tbl and a.attnum > 0 and not a.attisdropped
      and a.attgenerated = '' and a.attidentity = ''
      and snapshot ? a.attname
      and a.attname not in ('id', 'created_at', 'created_by', 'updated_at', 'updated_by', 'needs_review');

    if exists_now then
      execute format('update %1$s t set (%2$s) = (select %2$s from jsonb_populate_record(null::%1$s, $1)) where t.id = $2',
                     tbl, cols)
        using snapshot, entry.record_id;
    else
      execute format('insert into %1$s (id, %2$s) select id, %2$s from jsonb_populate_record(null::%1$s, $1)',
                     tbl, cols)
        using snapshot;
    end if;
  end if;

  -- Close every pending review on this record: the admin has decided.
  update public.audit_log
     set review_status = 'rolled_back', reviewed_by = private.current_person_id(),
         reviewed_at = now(), review_note = p_note
   where table_name = entry.table_name and record_id = entry.record_id
     and review_status = 'needs_review';

  if exists (
    select 1 from pg_catalog.pg_attribute a
    where a.attrelid = tbl and a.attname = 'needs_review' and not a.attisdropped
  ) then
    execute format('update %s set needs_review = false where id = $1', tbl) using entry.record_id;
  end if;
end;
$$;

-- Daily keep-alive ping from the backups repo. Returns no data.
create function public.keep_alive()
returns text
language sql stable set search_path = ''
as $$ select 'ok' $$;

revoke all on function public.my_access() from public, anon;
revoke all on function public.approve_review(text, uuid, text) from public, anon;
revoke all on function public.rollback_record(bigint, text, text) from public, anon;
grant execute on function public.my_access() to authenticated;
grant execute on function public.approve_review(text, uuid, text) to authenticated;
grant execute on function public.rollback_record(bigint, text, text) to authenticated;
grant execute on function public.keep_alive() to anon, authenticated;

-- -----------------------------------------------------------------------------
-- 5. Row-level security
-- -----------------------------------------------------------------------------

alter table public.people    enable row level security;
alter table public.apps      enable row level security;
alter table public.app_roles enable row level security;
alter table public.hub_admin enable row level security;
alter table public.projects  enable row level security;
alter table public.vocab     enable row level security;
alter table public.audit_log enable row level security;

-- Anonymous users: no table privileges at all (belt and braces with RLS).
revoke all on public.people, public.apps, public.app_roles, public.hub_admin,
              public.projects, public.vocab, public.audit_log from anon;
-- The history is written only by the database.
revoke insert, update, delete, truncate on public.audit_log from authenticated;
revoke insert, delete, truncate on public.hub_admin from authenticated;

-- people: members read; People editors add and edit; the admin deletes.
-- Everyone signed in can read their own record.
create policy people_select on public.people for select to authenticated
  using ((select private.is_member()) or user_id = (select auth.uid()));
create policy people_insert on public.people for insert to authenticated
  with check ((select private.has_app_role('people', 'editor')));
create policy people_update on public.people for update to authenticated
  using ((select private.has_app_role('people', 'editor')))
  with check ((select private.has_app_role('people', 'editor')));
create policy people_delete on public.people for delete to authenticated
  using ((select private.is_admin()));

-- apps: anyone signed in reads (for the tiles); the admin edits.
create policy apps_select on public.apps for select to authenticated
  using (true);
create policy apps_write on public.apps for all to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));

-- app_roles: own roles, People viewers and the admin read; the admin edits.
create policy app_roles_select on public.app_roles for select to authenticated
  using (
    (select private.has_app_role('people', 'viewer'))
    or person_id = (select private.current_person_id())
  );
create policy app_roles_write on public.app_roles for all to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));

-- hub_admin: members read; the admin hands over.
create policy hub_admin_select on public.hub_admin for select to authenticated
  using ((select private.is_member()));
create policy hub_admin_update on public.hub_admin for update to authenticated
  using ((select private.is_admin())) with check (true);

-- projects: members read; Sites editors add and edit (locked edits are marked);
-- the admin deletes.
create policy projects_select on public.projects for select to authenticated
  using ((select private.is_member()));
create policy projects_insert on public.projects for insert to authenticated
  with check ((select private.has_app_role('sites', 'editor')));
create policy projects_update on public.projects for update to authenticated
  using ((select private.has_app_role('sites', 'editor')))
  with check ((select private.has_app_role('sites', 'editor')));
create policy projects_delete on public.projects for delete to authenticated
  using ((select private.is_admin()) or (not is_locked and (select private.has_app_role('sites', 'editor'))));

-- vocab: members read; the admin edits.
create policy vocab_select on public.vocab for select to authenticated
  using ((select private.is_member()));
create policy vocab_write on public.vocab for all to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));

-- audit_log: viewers of the owning app read; the admin reads all.
create policy audit_log_select on public.audit_log for select to authenticated
  using (private.has_app_role(app, 'viewer'));

-- -----------------------------------------------------------------------------
-- 6. Starting data (no personal data)
-- -----------------------------------------------------------------------------

insert into public.apps (key, name, description, path, external_url, status, is_public, sort_order) values
  ('hub',          'HAPs Hub',               'Landing page, sign-in and review.',                           '',             null, 'live',    false,  0),
  ('people',       'People',                 'Lab members, operators, logins and roles.',                   'people',       null, 'planned', false, 10),
  ('sites',        'Sampling Sites',         'GAPS and GAPS-MC sites, contacts and map.',                   'sites',        null, 'planned', false, 20),
  ('calendar',     'GAPS Calendar',          'Deployment schedule by network, year and quarter.',           'calendar',     null, 'planned', false, 30),
  ('standards',    'Standards',              'Mixes, dilutions and calibration curves.',                    'standards',    null, 'planned', false, 40),
  ('sample-bank',  'Sample Bank',            'Samples, blanks and their status history.',                   'sample-bank',  null, 'planned', false, 50),
  ('extraction',   'Extraction Tracker',     'Extraction batches, standards used and step checklists.',     'extraction',   null, 'planned', false, 60),
  ('air-volume',   'Air Volume Calculator',  'Effective air volumes for passive samplers. Open to all.',     'air-volume',   null, 'planned', true,  70),
  ('publications', 'Publication Library',    'Papers from the networks, searchable by topic.',              'publications', null, 'planned', false, 80),
  ('gaps-globe',   'GAPS Globe',             'Interactive map of the GAPS network data.',                   null, 'https://haps-lab.github.io/gaps-globe/', 'live', true, 90);

insert into public.vocab (list, code, label, description, sort_order) values
  ('person_kind', 'lab_member',   'Lab member',   null, 10),
  ('person_kind', 'student',      'Student',      null, 20),
  ('person_kind', 'visitor',      'Visitor',      null, 30),
  ('person_kind', 'site_contact', 'Site contact', 'Operator or backup at a sampling site.', 40),
  ('person_kind', 'partner',      'Partner',      null, 50),
  ('site_status', 'active',       'Active',       null, 10),
  ('site_status', 'inactive',     'Inactive',     null, 20),
  ('site_status', 'paused',       'Paused',       null, 30),
  ('sampler_media', 'PUF',  'PUF disk', 'Polyurethane foam disk.', 10),
  ('sampler_media', 'SIP',  'SIP disk', 'Sorbent-impregnated PUF disk.', 20),
  ('sampler_media', 'PDMS', 'PDMS',     'Polydimethylsiloxane sampler.', 30);

insert into public.projects (code, name, kind, start_year, description) values
  ('GAPS',    'Global Atmospheric Passive Sampling network', 'network', 2005, 'GAPS Year = year - 2004 (Y1 = 2005).'),
  ('GAPS-MC', 'GAPS Megacities',                             'network', 2018, 'GAPS-MC Year = year - 2017 (Y1 = 2018).');

-- Regions and site types belong to each network (other projects may use their own lists or none).
insert into public.vocab (list, code, label, description, sort_order, project_id)
select l.list, l.code, l.label, l.description, l.sort_order, p.id
from public.projects p
cross join (values
  ('region',    'AF', 'Africa',                          null, 10),
  ('region',    'AS', 'Asia-Pacific',                    null, 20),
  ('region',    'EE', 'Eastern Europe',                  null, 30),
  ('region',    'GR', 'Latin America and Caribbean',     'GRULAC', 40),
  ('region',    'WE', 'Western Europe and others',       null, 50),
  ('site_type', 'BG', 'Background',   null, 10),
  ('site_type', 'RU', 'Rural',        null, 20),
  ('site_type', 'UR', 'Urban',        null, 30),
  ('site_type', 'AG', 'Agricultural', null, 40),
  ('site_type', 'PO', 'Polar',        null, 50)
) as l(list, code, label, description, sort_order)
where p.code in ('GAPS', 'GAPS-MC');

-- -----------------------------------------------------------------------------
-- 7. The first admin: the one login that exists when this migration runs.
--    Nothing personal is written in this file. With no login (a fresh local
--    test database) this step is skipped; with more than one it stops.
-- -----------------------------------------------------------------------------

do $$
declare
  n integer;
begin
  select count(*) into n from auth.users;
  if n = 0 then
    raise notice 'No login exists yet: no admin set (expected on a local test database).';
    return;
  elsif n > 1 then
    raise exception 'Expected exactly one login to make the admin, found %. Nothing was changed. See docs/runbooks/add-user.md.', n;
  end if;

  insert into public.people (user_id, full_name, email, kind)
  select u.id,
         coalesce(nullif(btrim(u.raw_user_meta_data ->> 'full_name'), ''), split_part(u.email, '@', 1)),
         u.email,
         'lab_member'
  from auth.users u
  where not exists (select 1 from public.people p where p.user_id = u.id);

  insert into public.hub_admin (person_id)
  select p.id from public.people p where p.user_id is not null;
end;
$$;
