-- =============================================================================
-- 20261227180000_people_details.sql
-- Affects: people, sites (contacts), hub (My account), sample-bank (contacts).
--
-- First of two steps that decide who sees and changes what about people. This one
-- prepares: it adds what the next releases of the apps need, and closes gaps. The
-- released apps keep working. The second step (20261227190000_access_levels.sql) comes
-- after those releases, and hides the sensitive columns.
--
--   1. people_details(): phone, email, notes and whether someone has a login, only for
--      people who may see them.
--   2. update_my_details(): everyone corrects their own phone, email and organisation.
--   3. People has two roles only, viewer and editor. Contributors there become viewers.
--   4. Whatever decides who gets in belongs to the admin: also the kind of a person with
--      a login, and marking them as left or active again.
--   5. Sites editors add and correct site contacts without approval; Sites contributors
--      with approval.
--   6. The history of people, roles and the admin role is for People editors and the admin,
--      because it holds old phone numbers and notes.
--   7. A new login that matches nobody starts as a visitor, not as a lab member.
--
-- No new tables, so no new table grants.
--
-- Never edit this file once it has been applied; add a new migration instead.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Details of people, for those who may see them
-- -----------------------------------------------------------------------------

-- People editors and the admin: everything about everyone.
-- Everyone: their own phone and email.
-- Whoever sees Sampling Sites or the Sample Bank: phone and email of current site contacts,
-- to write to them about parcels. Anyone who is not of the kind "Site contact" counts only
-- once the link to the site is approved; otherwise a contributor could read the phone of
-- any colleague by naming them as a contact.
create function public.people_details()
returns table (id uuid, email text, phone text, notes text, has_login boolean)
language plpgsql stable security definer set search_path = ''
as $$
#variable_conflict use_column
declare
  everything boolean := private.has_app_role('people', 'editor');
  contacts boolean := private.has_app_role('sites', 'viewer') or private.has_app_role('sample-bank', 'viewer');
  me uuid := private.current_person_id();
begin
  return query
    select p.id, p.email, p.phone,
           case when everything then p.notes end,
           case when everything then p.user_id is not null end
    from public.people p
    where everything
       or p.id = me
       or (contacts and exists (
             select 1 from public.site_contacts c
             where c.person_id = p.id and c.ended_on is null
               and (p.kind = 'site_contact' or not c.needs_review)))
    order by p.id;
end;
$$;

comment on function public.people_details() is
  'Phone, email, notes and whether someone has a login, one row per person whose details the signed-in person may see. Notes and logins only for People editors and the admin.';

revoke all on function public.people_details() from public, anon;
grant execute on function public.people_details() to authenticated;

-- -----------------------------------------------------------------------------
-- 2. One's own details
-- -----------------------------------------------------------------------------

-- The email is the one for contact; the one used to sign in does not change.
create function public.update_my_details(p_email text, p_phone text, p_affiliation text)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  update public.people
     set email = nullif(btrim(p_email), ''),
         phone = nullif(btrim(p_phone), ''),
         affiliation = nullif(btrim(p_affiliation), '')
   where id = private.current_person_id();
  if not found then
    raise exception 'Your account is not set up yet.' using errcode = '42501';
  end if;
end;
$$;

revoke all on function public.update_my_details(text, text, text) from public, anon;
grant execute on function public.update_my_details(text, text, text) to authenticated;

-- As before, with the details that people can correct themselves.
create or replace function public.my_access()
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'person', (
      select jsonb_build_object('id', p.id, 'full_name', p.full_name, 'initials', p.initials,
                                'email', p.email, 'phone', p.phone, 'affiliation', p.affiliation)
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

-- -----------------------------------------------------------------------------
-- 3. Roles in People: viewer or editor
-- -----------------------------------------------------------------------------

update public.app_roles set role = 'viewer' where app = 'people' and role = 'contributor';
alter table public.app_roles add constraint app_roles_people_role_check
  check (app <> 'people' or role in ('viewer', 'editor'));

comment on column public.app_roles.role is 'viewer, contributor or editor; in the app people only viewer or editor.';

-- -----------------------------------------------------------------------------
-- 4. Who may change what about a person
-- -----------------------------------------------------------------------------

create or replace function private.guard_people()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  admin_person uuid := (select person_id from public.hub_admin);
  changed text[];
begin
  -- Nobody (the admin included) can mark the current admin as left or take away
  -- their login: either would remove the admin role with no way back from the apps.
  if private.is_api_call() and tg_op = 'UPDATE' and old.id = admin_person
     and (not new.active or new.user_id is distinct from old.user_id) then
    raise exception 'The Hub admin cannot be marked as left or lose their login. Hand over the admin role first.'
      using errcode = '42501';
  end if;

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

  if tg_op = 'UPDATE' then
    -- These two decide what a person with a login can open.
    if old.user_id is not null and (new.kind, new.active) is distinct from (old.kind, old.active) then
      raise exception 'Only the admin can change the kind of a person with a login, or mark them as left.'
        using errcode = '42501';
    end if;
    -- People correcting their own details, and Sites contributors correcting a contact.
    if not private.has_app_role('people', 'editor') then
      select array_agg(n.key) into changed
      from jsonb_each(to_jsonb(new)) n
      where n.value is distinct from to_jsonb(old) -> n.key
        and n.key not in ('full_name', 'affiliation', 'phone', 'email', 'updated_at', 'updated_by', 'needs_review');
      if changed is not null then
        raise exception 'Only a People editor can change this about a person.' using errcode = '42501';
      end if;
    end if;
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;

-- People editors add and edit everyone; Sites contributors and editors, site contacts.
alter policy people_insert on public.people
  with check (
    (select private.has_app_role('people', 'editor'))
    or (kind = 'site_contact' and (select private.has_app_role('sites', 'contributor')))
  );
alter policy people_update on public.people
  using (
    (select private.has_app_role('people', 'editor'))
    or (kind = 'site_contact' and (select private.has_app_role('sites', 'contributor')))
  )
  with check (
    (select private.has_app_role('people', 'editor'))
    or (kind = 'site_contact' and (select private.has_app_role('sites', 'contributor')))
  );

-- -----------------------------------------------------------------------------
-- 5. When a change needs approval
-- -----------------------------------------------------------------------------

-- As before, plus People: one's own details never wait, and neither do site contacts
-- added or corrected by a Sites editor.
create or replace function private.needs_approval(p_app text, p_table text, p_record jsonb, p_old jsonb)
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
  if p_table = 'people' then
    return not (
      coalesce((p_old ->> 'id')::uuid = me, false)
      or (p_record ->> 'kind' = 'site_contact' and private.has_app_role('sites', 'editor'))
    );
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

-- -----------------------------------------------------------------------------
-- 6. Who reads the history of people, and who has which role
-- -----------------------------------------------------------------------------

alter policy audit_log_select on public.audit_log
  using (
    (select private.is_admin())
    or (
      app = any ((select private.my_apps())::text[])
      -- Whole records, with old phone numbers, notes and logins.
      and (table_name not in ('people', 'app_roles', 'hub_admin') or (select private.has_app_role('people', 'editor')))
    )
  );

-- Everyone sees their own roles; People editors and the admin see everybody's.
alter policy app_roles_select on public.app_roles
  using (
    (select private.has_app_role('people', 'editor'))
    or person_id = (select private.current_person_id())
  );

-- -----------------------------------------------------------------------------
-- 7. New logins
-- -----------------------------------------------------------------------------

-- As before, but a login that matches nobody starts as a visitor, who sees nothing until
-- the admin has looked at it.
create or replace function private.handle_new_auth_user()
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
        'visitor'
      )
      on conflict do nothing;
    end if;
  exception when others then
    raise warning 'Could not create a people record for login %: %', new.id, sqlerrm;
  end;
  return new;
end;
$$;
