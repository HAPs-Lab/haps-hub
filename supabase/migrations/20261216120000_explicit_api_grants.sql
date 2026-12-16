-- =============================================================================
-- 20261216120000_explicit_api_grants.sql
-- Affects: hub, core (and every later app).
--
-- New Supabase projects no longer give the API roles access to new tables
-- automatically, so signed-in people got "permission denied for table apps".
-- This grants each table exactly the commands it needs; row-level security
-- still decides which rows each person may read or change.
--
-- From now on, new tables get nothing by default, both on the
-- live project and on the local test database. Every migration must grant
-- what it needs explicitly, and the tests fail if it forgets. (Functions are
-- always callable by everyone unless revoked one by one, so each new function
-- must "revoke all ... from public, anon" and grant explicitly; a test checks it.)
-- =============================================================================

alter default privileges for role postgres in schema public revoke all on tables from authenticated;
alter default privileges for role postgres in schema public revoke all on sequences from authenticated;

-- Start from nothing, so the live and local databases end up identical.
revoke all on public.people, public.apps, public.app_roles, public.hub_admin,
              public.projects, public.vocab, public.audit_log from authenticated;

-- Tables people edit through the apps (row-level security limits who and what).
grant select, insert, update, delete
  on public.people, public.apps, public.app_roles, public.projects, public.vocab
  to authenticated;

-- The single admin row: read, and handed over by update only.
grant select, update on public.hub_admin to authenticated;

-- The history: read only; written by the database itself.
grant select on public.audit_log to authenticated;
