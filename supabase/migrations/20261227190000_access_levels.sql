-- =============================================================================
-- 20261227190000_access_levels.sql
-- Affects: every app (who sees it).
--
-- Second of two steps (see 20261227180000_people_details.sql). To be merged only when the
-- app releases that read people_details() are deployed: older versions ask for all
-- columns of people, which is refused from here on.
--
--   1. Lab members and students with a login see every app without a role. Roles are for
--      adding, editing and approving. Everyone else sees only the apps they have a role in.
--   2. Each app's data is readable only by people who can open that app. Shared by all
--      members: names of people, projects, lists and who the admin is.
--   3. Email, phone, notes and the login of people cannot be read from the table any
--      more, only through people_details().
--
-- No new tables. Section 3 replaces the grant to read public.people.
--
-- Never edit this file once it has been applied; add a new migration instead.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Lab members and students see every app
-- -----------------------------------------------------------------------------

-- True for an active lab member or student. Only the admin can change the kind of a
-- person with a login (guard_people), so nobody can give themself this.
create function private.is_lab_person()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.people p
    where p.user_id = (select auth.uid()) and p.active and p.kind in ('lab_member', 'student')
  )
$$;
revoke all on function private.is_lab_person() from public, anon;

-- True when the signed-in person has at least the given role in the app. The admin
-- passes every check, lab members and students are viewers everywhere, and an unknown
-- role name passes none.
create or replace function private.has_app_role(p_app text, p_min_role text default 'viewer')
returns boolean
language sql stable security definer set search_path = ''
as $$
  select private.is_admin()
    or (p_min_role = 'viewer' and private.is_lab_person())
    or exists (
      select 1 from public.app_roles r
      join public.people p on p.id = r.person_id
      where p.user_id = (select auth.uid()) and p.active
        and r.app = p_app
        and array_position(array['viewer', 'contributor', 'editor'], r.role)
         >= array_position(array['viewer', 'contributor', 'editor'], p_min_role)
    )
$$;

-- Signed in and active, and the admin, a lab member, a student or anyone with a role.
create or replace function private.is_member()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select private.is_admin() or private.is_lab_person() or exists (
    select 1 from public.app_roles r
    join public.people p on p.id = r.person_id
    where p.user_id = (select auth.uid()) and p.active
  )
$$;

-- Role of the signed-in person in each app they can open. The Hub itself and apps hosted
-- elsewhere have no roles.
create function private.my_roles()
returns table (app text, role text)
language sql stable security definer set search_path = ''
as $$
  select a.key, coalesce(r.role, 'viewer')
  from public.people p
  cross join public.apps a
  left join public.app_roles r on r.person_id = p.id and r.app = a.key
  where p.user_id = (select auth.uid()) and p.active
    and (r.role is not null
         or (p.kind in ('lab_member', 'student') and a.key <> 'hub' and a.external_url is null and a.status <> 'retired'))
$$;
revoke all on function private.my_roles() from public, anon;

-- Apps the signed-in person can open.
create or replace function private.my_apps()
returns text[]
language sql stable security definer set search_path = ''
as $$
  select coalesce(array_agg(r.app), '{}') from private.my_roles() r
$$;

-- As before, but the roles include the apps that lab members and students see anyway.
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
      from private.my_roles() r
    ), '[]'::jsonb)
  )
$$;

comment on table public.app_roles is 'Role of a person in one app: viewer (see, search, export), contributor (also add and edit; changes wait for approval) or editor (add and edit without review, and approve or deny). Lab members and students are viewers everywhere without a row here. Only the admin gives roles. Owner app: people.';

-- -----------------------------------------------------------------------------
-- 2. Each app's data for the people who can open it
-- -----------------------------------------------------------------------------

-- The Sample Bank shows sites and their contacts too.
alter policy sites_select on public.sites
  using ((select private.has_app_role('sites')) or (select private.has_app_role('sample-bank')));
alter policy site_contacts_select on public.site_contacts
  using ((select private.has_app_role('sites')) or (select private.has_app_role('sample-bank')));

alter policy calendar_entries_select on public.calendar_entries
  using ((select private.has_app_role('calendar')));
alter policy calendar_notes_select on public.calendar_notes
  using ((select private.has_app_role('calendar')));

alter policy chemicals_select on public.chemicals
  using ((select private.has_app_role('standards')));
alter policy standards_select on public.standards
  using ((select private.has_app_role('standards')));
alter policy calibration_curves_select on public.calibration_curves
  using ((select private.has_app_role('standards')));

alter policy samples_select on public.samples
  using ((select private.has_app_role('sample-bank')));
alter policy sample_events_select on public.sample_events
  using ((select private.has_app_role('sample-bank')));

-- Names stay readable to every member, for "who did it". Everyone reads their own record.
alter policy people_select on public.people
  using ((select private.is_member()) or id = (select private.current_person_id()));

-- -----------------------------------------------------------------------------
-- 3. Sensitive columns of people
-- -----------------------------------------------------------------------------

revoke select on public.people from authenticated;
grant select (id, full_name, initials, kind, affiliation, active, needs_review,
              created_at, created_by, updated_at, updated_by)
  on public.people to authenticated;

comment on column public.people.user_id is 'The login (Supabase auth user) of this person; empty for people who never sign in, such as site operators. Only the admin can change it. Cannot be read from the table.';
comment on column public.people.email is 'Contact email; a new login with the same email is linked to this person automatically. Read through people_details().';
comment on column public.people.kind is 'Vocabulary list person_kind (lab member, student, visitor, site contact, partner). Lab members and students with a login see every app.';
comment on column public.people.phone is 'Contact telephone. Read through people_details().';
comment on column public.people.notes is 'Free notes, for People editors and the admin. Read through people_details().';
