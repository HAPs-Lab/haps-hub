# Database changelog

One entry per migration, newest first. Each names the apps it affects.

## 20261216210000_people_tile_live

- **Affects:** hub (the People tile), people.
- The People tile on the Hub is switched to live: people@0.1.0 is released and deployed.
  Tests: `supabase/tests/database/apps.test.sql`.

## 20261216200000_people_app

- **Affects:** people (and hub, whose admin role it protects).
- The Hub admin can no longer lock themself out: while a person is admin, their record
  cannot be marked as left and their login cannot be unlinked or moved (hand over first).
- New `admin_logins()` (admin only): every login, its last sign-in and linked person, for
  the People app. Execute revoked from public and anon, granted to signed-in users.
- No new tables or columns. Tests: `supabase/tests/database/people.test.sql`.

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
