-- =============================================================================
-- 20261223170000_contributors_and_review.sql
-- Affects: hub (Review page), people, and every later app that uses review markers.
--
-- Reviews now depend on WHO makes a change, not on whether the record is locked:
--
--   viewer       sees, searches and exports
--   contributor  also adds and edits; every change shows at once, marked as pending
--   editor       adds and edits without review, and approves or denies pending changes
--   admin        everything, in every app
--
-- What changes:
--   1. New role "contributor". Existing viewers and editors keep their role.
--   2. New records can be pending too, not only edits. People get review markers.
--   3. approve_changes() and deny_changes() take many changes at once, and only the
--      changes the reviewer has seen: anything newer stays pending.
--   4. Editors review in their own apps, only on tables with review markers. Roles,
--      lists, logins and the admin role stay with the admin.
--   5. rollback_record(): earlier pending changes stay pending, and restoring an old
--      version of a person no longer touches which login they use.
--   6. The admin row cannot be deleted, and stored list codes cannot change.
--   7. The history policy looks up the reader's apps once per query (faster).
--
-- One new column (people.needs_review); no new tables, so no new table grants.
-- projects.is_locked is no longer used; it stays so that nothing is lost.
--
-- Never edit this file once it has been applied; add a new migration instead.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Roles
-- -----------------------------------------------------------------------------

alter table public.app_roles drop constraint app_roles_role_check;
alter table public.app_roles add constraint app_roles_role_check
  check (role in ('viewer', 'contributor', 'editor'));

comment on table public.app_roles is 'Role of a person in one app: viewer (see, search, export), contributor (also add and edit; changes wait for approval) or editor (add and edit without review, and approve or deny). Only the admin gives roles. Owner app: people.';
comment on column public.app_roles.role is 'viewer, contributor or editor.';

-- True when the signed-in person has at least the given role in the app. The admin
-- passes every check; an unknown role name passes none.
create or replace function private.has_app_role(p_app text, p_min_role text default 'viewer')
returns boolean
language sql stable security definer set search_path = ''
as $$
  select private.is_admin() or exists (
    select 1 from public.app_roles r
    join public.people p on p.id = r.person_id
    where p.user_id = (select auth.uid()) and p.active
      and r.app = p_app
      and array_position(array['viewer', 'contributor', 'editor'], r.role)
       >= array_position(array['viewer', 'contributor', 'editor'], p_min_role)
  )
$$;

-- True when a table has review markers.
create function private.has_review(p_table text)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from pg_catalog.pg_attribute a
    where a.attrelid = to_regclass(format('public.%I', p_table))
      and a.attname = 'needs_review' and not a.attisdropped
  )
$$;

-- Who may approve, deny or restore. Editors only on tables with review markers:
-- otherwise a People editor could "restore" roles or even the admin role.
create function private.can_review(p_app text, p_table text)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select private.is_admin()
      or (private.has_review(p_table) and private.has_app_role(p_app, 'editor'))
$$;

revoke all on function private.has_review(text) from public, anon;
revoke all on function private.can_review(text, text) from public, anon;

-- -----------------------------------------------------------------------------
-- 2. Pending markers
-- -----------------------------------------------------------------------------

alter table public.people add column needs_review boolean not null default false;
comment on column public.people.needs_review is 'True while a contributor''s change waits for approval. Kept by the database.';
comment on column public.projects.needs_review is 'True while a contributor''s change waits for approval. Kept by the database.';
comment on column public.projects.is_locked is 'Not used since December 2026: reviews depend on the person''s role.';
comment on table public.projects is 'Sampling networks and projects (GAPS, GAPS-MC; later others). Contributors'' changes are marked as pending. Owner app: sites.';
comment on table public.audit_log is 'History of every insert, edit and delete in the Hub, written by the database itself. Nobody can edit it; only approving, denying and restoring update the review columns.';
comment on column public.audit_log.review_status is 'not_needed, needs_review (a contributor''s change waiting for approval), approved, or rolled_back (denied).';
comment on column public.audit_log.reviewed_by is 'Editor or admin who approved or denied.';
comment on column public.audit_log.review_note is 'Optional note from the reviewer.';

-- Finding what is pending on one record.
create index audit_log_pending_record_idx on public.audit_log (table_name, record_id)
  where review_status = 'needs_review';

-- Keeps needs_review equal to "something in the history of this record is pending".
-- Nobody can set or clear it by hand. Argument: the app that owns the table.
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
      not private.has_app_role(tg_argv[0], 'editor')
      and (tg_op = 'INSERT' or (to_jsonb(new) - book) is distinct from (to_jsonb(old) - book))
    );
  return new;
end;
$$;

drop trigger b_guard_review on public.projects;
create trigger b_guard_review before insert or update on public.projects
  for each row execute function private.guard_review('sites');
create trigger b_guard_review before insert or update on public.people
  for each row execute function private.guard_review('people');

-- Writes every change to audit_log. Argument: the app that owns the table.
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
     and not private.has_app_role(tg_argv[0], 'editor') then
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

-- Contributors add and edit; only the admin deletes (editors deny pending entries).
alter policy people_insert on public.people
  with check ((select private.has_app_role('people', 'contributor')));
alter policy people_update on public.people
  using ((select private.has_app_role('people', 'contributor')))
  with check ((select private.has_app_role('people', 'contributor')));
alter policy projects_insert on public.projects
  with check ((select private.has_app_role('sites', 'contributor')));
alter policy projects_update on public.projects
  using ((select private.has_app_role('sites', 'contributor')))
  with check ((select private.has_app_role('sites', 'contributor')));
alter policy projects_delete on public.projects
  using ((select private.is_admin()));

-- -----------------------------------------------------------------------------
-- 3. Approving, denying and restoring
-- -----------------------------------------------------------------------------

-- Accept pending changes, given by their number in the history. Returns how many.
-- A record keeps its marker while other changes to it are still pending.
create function public.approve_changes(p_audit_ids bigint[], p_note text default null)
returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  t record;
  done integer := 0;
begin
  for t in
    select l.table_name, l.app, array_agg(l.id) as ids, array_agg(distinct l.record_id) as records
    from public.audit_log l
    where l.id = any (p_audit_ids) and l.review_status = 'needs_review'
    group by l.table_name, l.app
  loop
    if not private.can_review(t.app, t.table_name) then
      raise exception 'Only an editor of this app can approve changes.' using errcode = '42501';
    end if;
    update public.audit_log
       set review_status = 'approved', reviewed_by = private.current_person_id(),
           reviewed_at = now(), review_note = p_note
     where id = any (t.ids) and review_status = 'needs_review';
    done := done + coalesce(array_length(t.ids, 1), 0);
    -- The guard trigger works out the marker again.
    execute format('update public.%I set needs_review = false where id = any ($1)', t.table_name)
      using t.records;
  end loop;
  return done;
end;
$$;

-- Put a record back to its state before ('before') or after ('after') a given
-- change. Restores deleted records too. This is itself recorded in the history.
--
-- A snapshot is the whole record, so changes made after that point are undone as
-- well; pending ones among them are closed. Earlier pending changes stay pending.
create or replace function public.rollback_record(p_audit_id bigint, p_to text default 'before', p_note text default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  entry public.audit_log;
  snapshot jsonb;
  tbl regclass;
  cols text;
  skip text[] := array['id', 'created_at', 'created_by', 'updated_at', 'updated_by', 'needs_review'];
  exists_now boolean;
begin
  if p_to not in ('before', 'after') then
    raise exception 'p_to must be before or after.' using errcode = '22023';
  end if;
  select * into entry from public.audit_log where id = p_audit_id;
  -- One message for "not found" and "not yours", so nothing is given away.
  if entry.id is null or not private.can_review(entry.app, entry.table_name) then
    raise exception 'Only an editor of this app can restore records.' using errcode = '42501';
  end if;

  snapshot := case when p_to = 'before' then entry.old_values else entry.new_values end;
  tbl := to_regclass(format('public.%I', entry.table_name));
  if tbl is null then
    raise exception 'Table % no longer exists.', entry.table_name using errcode = '42P01';
  end if;

  -- Logins are linked and unlinked on purpose, never as a side effect.
  if entry.table_name = 'people' then
    skip := skip || 'user_id'::text;
  end if;

  -- First close the pending changes this undoes; the guard trigger then works out
  -- the marker from what is left.
  update public.audit_log
     set review_status = 'rolled_back', reviewed_by = private.current_person_id(),
         reviewed_at = now(), review_note = p_note
   where table_name = entry.table_name and record_id = entry.record_id
     and review_status = 'needs_review'
     and (id > entry.id or (p_to = 'before' and id = entry.id));

  execute format('select exists (select 1 from %s where id = $1)', tbl)
    into exists_now using entry.record_id;

  if snapshot is null then
    -- Before it was added, the record did not exist.
    if exists_now then
      execute format('delete from %s where id = $1', tbl) using entry.record_id;
    end if;
    return;
  end if;

  -- Writable columns present in the snapshot, except those listed in skip.
  select string_agg(format('%I', a.attname), ', ' order by a.attnum) into cols
  from pg_catalog.pg_attribute a
  where a.attrelid = tbl and a.attnum > 0 and not a.attisdropped
    and a.attgenerated = '' and a.attidentity = ''
    and snapshot ? a.attname
    and a.attname <> all (skip);

  if exists_now then
    execute format('update %1$s t set (%2$s) = (select %2$s from jsonb_populate_record(null::%1$s, $1)) where t.id = $2',
                   tbl, cols)
      using snapshot, entry.record_id;
  else
    execute format('insert into %1$s (id, %2$s) select id, %2$s from jsonb_populate_record(null::%1$s, $1)',
                   tbl, cols)
      using snapshot;
  end if;
end;
$$;

-- Refuse pending changes: each record goes back to how it was before the first of
-- them, and a record that was new is removed. All or nothing. If a record has newer
-- changes than the ones given, it stops with code HH409 instead of discarding work
-- the reviewer may not have seen; p_force undoes those too.
create function public.deny_changes(p_audit_ids bigint[], p_note text default null, p_force boolean default false)
returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  r record;
  done integer := 0;
begin
  for r in
    select l.table_name, l.record_id, l.app, min(l.id) as first_id, max(l.id) as last_id, count(*) as n
    from public.audit_log l
    where l.id = any (p_audit_ids) and l.review_status = 'needs_review'
    group by l.table_name, l.record_id, l.app
    -- Newest first, so that records pointing to older ones go before them.
    order by min(l.id) desc
  loop
    if not private.can_review(r.app, r.table_name) then
      raise exception 'Only an editor of this app can deny changes.' using errcode = '42501';
    end if;
    if not p_force and exists (
      select 1 from public.audit_log l
      where l.table_name = r.table_name and l.record_id = r.record_id and l.id > r.first_id
        and not (l.id = any (p_audit_ids))
    ) then
      raise exception 'A record was changed again after this.' using errcode = 'HH409';
    end if;
    perform public.rollback_record(r.first_id, 'before', p_note);
    done := done + r.n;
  end loop;
  return done;
end;
$$;

-- Accept everything pending on one record. Used by Hub 0.1.0; newer versions call
-- approve_changes().
create or replace function public.approve_review(p_table text, p_record_id uuid, p_note text default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  ids bigint[];
begin
  if not private.is_admin() and not exists (
    select 1 from public.audit_log l
    where l.table_name = p_table and l.record_id = p_record_id and private.can_review(l.app, l.table_name)
  ) then
    raise exception 'Only an editor of this app can approve changes.' using errcode = '42501';
  end if;
  select array_agg(l.id) into ids from public.audit_log l
  where l.table_name = p_table and l.record_id = p_record_id and l.review_status = 'needs_review';
  perform public.approve_changes(coalesce(ids, '{}'), p_note);
end;
$$;

revoke all on function public.approve_changes(bigint[], text) from public, anon;
revoke all on function public.deny_changes(bigint[], text, boolean) from public, anon;
revoke all on function public.rollback_record(bigint, text, text) from public, anon;
revoke all on function public.approve_review(text, uuid, text) from public, anon;
grant execute on function public.approve_changes(bigint[], text) to authenticated;
grant execute on function public.deny_changes(bigint[], text, boolean) to authenticated;
grant execute on function public.rollback_record(bigint, text, text) to authenticated;
grant execute on function public.approve_review(text, uuid, text) to authenticated;

-- -----------------------------------------------------------------------------
-- 4. The Hub always keeps its admin row
-- -----------------------------------------------------------------------------

create function private.keep_hub_admin()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if private.is_api_call() then
    raise exception 'The Hub must always have an admin. Hand over the role instead.' using errcode = '42501';
  end if;
  return old;
end;
$$;

create trigger b_keep_hub_admin before delete on public.hub_admin
  for each row execute function private.keep_hub_admin();

-- -----------------------------------------------------------------------------
-- 5. Stored codes do not change
-- -----------------------------------------------------------------------------

create function private.guard_vocab()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if not private.is_api_call() then
    return case when tg_op = 'DELETE' then old else new end;
  end if;
  if tg_op = 'DELETE' then
    raise exception 'List entries cannot be deleted, because records may use them. Retire the entry instead.'
      using errcode = '42501';
  end if;
  if new.list is distinct from old.list or new.code is distinct from old.code
     or new.project_id is distinct from old.project_id then
    raise exception 'The code of a list entry cannot change, because records use it. Add a new entry and retire this one.'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger b_guard_vocab before update or delete on public.vocab
  for each row execute function private.guard_vocab();

-- -----------------------------------------------------------------------------
-- 6. History policy: one lookup per query
-- -----------------------------------------------------------------------------

-- Apps in which the signed-in person has any role.
create function private.my_apps()
returns text[]
language sql stable security definer set search_path = ''
as $$
  select coalesce(array_agg(r.app), '{}')
  from public.app_roles r
  join public.people p on p.id = r.person_id
  where p.user_id = (select auth.uid()) and p.active
$$;
revoke all on function private.my_apps() from public, anon;
grant execute on function private.my_apps() to authenticated;

drop policy audit_log_select on public.audit_log;
create policy audit_log_select on public.audit_log for select to authenticated
  using ((select private.is_admin()) or app = any ((select private.my_apps())::text[]));
