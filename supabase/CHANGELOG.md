# Database changelog

One entry per migration, newest first. Each names the apps it affects.

## 20261216120000_explicit_api_grants

- **Affects:** hub, core (every app).
- Fixes "permission denied for table apps" on the live project: new Supabase projects
  no longer grant the API roles access to new tables automatically.
- Grants signed-in users exactly the commands each foundation table needs (row-level
  security still decides which rows); `audit_log` read-only; `hub_admin` read and update.
- New tables now get nothing by default, on the live and local databases alike, so a
  missing grant fails the tests (`supabase/tests/database/grants.test.sql`).

## 20261215120000_foundation

- **Affects:** hub, core (every app builds on it).
- Tables `people`, `apps`, `app_roles`, `hub_admin`, `projects`, `vocab`, `audit_log`.
- Standard columns kept by the database; history of every change; "Needs review"
  markers on locked records; admin approval (`approve_review`) and rollback (`rollback_record`).
- Row-level security on every table; anonymous users have no access (except `keep_alive()`).
- Starting lists: person kind, site status, sampler media, and regions and site types for GAPS and GAPS-MC.
- Projects GAPS (2005) and GAPS-MC (2018). App list for the Hub tiles.
- The one existing login becomes the Hub admin.
