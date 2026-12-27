# Database changelog

One entry per migration, newest first. Each names the apps it affects.

## 20261228110000_extraction_tile_live

- **Affects:** hub (the Extraction Tracker tile), extraction.
- The Extraction Tracker tile on the Hub is switched to live: extraction@0.1.0 is released and deployed.
  Tests: `supabase/tests/database/apps.test.sql`.

## 20261228100000_extraction_app

- **Affects:** extraction (first version), sample-bank (samples in a batch become extracted; lab blanks come from batches),
  hub (Review page shows the new records).
- New `procedures`, `extraction_batches`, `batch_items` and `batch_entries`, and the views `batch_samples` and `last_vials`.
- New `start_batch()`, `change_batch_samples()` and `delete_batch()`: a batch, its samples and what the Sample Bank says about them
  change together or not at all. New `save_entries()`: takes the boxes of the batch sheet, also twice or late from a phone
  that had no connection, and never overwrites what somebody else entered meanwhile.
- `sample_events` has a new column `batch_id`. As long as a sample is in a batch, that it was extracted cannot be taken back in
  the Sample Bank, and the day of its lab blanks follows the batch.
- Approval: routine work never waits; for contributors, procedures, changes to a finished batch and to what others recorded do. Lab
  blanks never wait, because they follow from a batch.
- People with a role only in the Extraction Tracker can read samples, their events, sites and standards.
- The released apps keep working. Tests: `supabase/tests/database/extraction.test.sql`.

## 20261227190000_access_levels

- **Affects:** every app (who sees it). Merge only after the releases that follow 20261227180000 are deployed: older
  versions ask for all columns of `people`, which is refused from here on.
- Lab members and students with a login are viewers of every app without a role; `my_access()` lists these roles too, so
  the released apps open for them.
- Each app's data is readable only with access to that app; until now a role in any app was enough. Names, projects,
  lists and who the admin is stay shared by all members. The Sample Bank also reads sites and their contacts.
- Email, phone, notes and login can no longer be read from `people`, only through `people_details()`.
- Tests: `supabase/tests/database/access_levels.test.sql`.

## 20261227180000_people_details

- **Affects:** people, sites (contacts), hub (My account), sample-bank (contacts).
- New `people_details()`: phone, email, notes and whether someone has a login, for those who may see them. New
  `update_my_details()`: one's own phone, email and organisation, without approval.
- People has viewers and editors only; contributors there become viewers.
- Only the admin changes the kind or Active of someone with a login. Until now a People contributor could take away or give
  back somebody's access.
- Sites editors add and correct site contacts without approval, Sites contributors with approval.
- The history of people, roles and the admin role is for People editors and the admin, and so are other people's roles.
- A new login that matches nobody starts as a visitor instead of a lab member.
- The released apps keep working. Tests: `supabase/tests/database/people_details.test.sql`.

## 20261227150000_sample_bank_tile_live

- **Affects:** hub (the Sample Bank tile), sample-bank.
- The Sample Bank tile on the Hub is switched to live: sample-bank@0.1.0 is released and deployed.
  Tests: `supabase/tests/database/apps.test.sql`.

## 20261226150000_sample_bank_app

- **Affects:** sample-bank (first version), sites (the code of a site with samples cannot change), hub (Review
  page shows the new records).
- New `samples`: samples, field blanks and lab blanks, with a code built by the database and the dates of their
  label. No letter and the letter A count as the same, so both cannot exist side by side.
- New `sample_events`: what happened to each sample. Taking one back sets `removed`.
- New view `sample_status`: every sample with its status, freezer and arrival, worked out from its events. It runs
  with the rights of the person asking.
- **Approval in the Sample Bank:** routine work never waits; contributors' new samples and changes to recorded
  values do. `needs_approval()` now also gets the record as it was before, and `guard_review()` and
  `audit_change()` pass it on; every other table works as before.
- Members read, Sample Bank contributors add and edit, the admin deletes. People can also remove samples they
  just added, for a day and while nobody else has recorded anything about them.
- New `save_parcel()`, `change_answer()` (received instead of not received, or the other way round) and
  `take_back()`: several changes in one go or not at all, with the rights of the person calling them.
- Lists: new `storage_place` and `not_received_reason`.
- No samples are added by the migration. The released apps keep working. Tests:
  `supabase/tests/database/sample_bank.test.sql`.

## 20261224190000_calibration_curves

- **Affects:** standards (new Curves tab), hub (Review page shows the new records).
- New `calibration_curves`: one record per curve, with what went into each vial in one JSON column.
  The database checks every level: standards, vials and solvents exist, and the volumes add up. One
  curve per name and day.
- Standards and vials used in a curve cannot be deleted: `keep_if_in_recipe()` and
  `prepare_standard()` now look at curves too. What they did for recipes is unchanged, except that a
  long list of users is cut short.
- Row-level security, explicit grants, history and review markers: members read, Standards
  contributors add and edit (pending), the admin deletes.
- No curves are added by the migration. The released app keeps working. Tests:
  `supabase/tests/database/curves.test.sql`.

## 20261224170000_standards_tile_live

- **Affects:** hub (the Standards tile), standards.
- The Standards tile on the Hub is switched to live: standards@0.1.0 is released and deployed.
  Tests: `supabase/tests/database/apps.test.sql`.

## 20261224150000_standards_app

- **Affects:** standards (first version), hub (Review page shows the new records).
- New `standards`: one record per preparation, with its code (built from initials and a lab-wide
  number, or typed), number of identical vials, which of them are empty, and its recipe in one
  JSON column. The database checks every recipe: what it uses exists, the volumes add up, and no
  standard is made from itself.
- New `chemicals`: the lab's list of chemicals, shared by later apps.
- Chemicals and standards used in a recipe cannot be deleted, also when denying a new one.
- Both have row-level security, explicit grants, history and review markers: members read,
  Standards contributors add and edit (pending), the admin deletes.
- Lists: new `standard_role` and `solvent`.
- Concentrations are not stored; the app computes them. No chemicals or standards are added by the
  migration. Tests: `supabase/tests/database/standards.test.sql`.

## 20261223230000_calendar_tile_live

- **Affects:** hub (the GAPS Calendar tile), calendar.
- The GAPS Calendar tile on the Hub is switched to live: calendar@0.1.0 is released and deployed.
  Tests: `supabase/tests/database/apps.test.sql`.

## 20261223220000_calendar_app

- **Affects:** calendar (first version), hub (Review page shows the new records).
- New `calendar_entries`: which sampler a network deploys from which quarter to which, whether it
  is archived, and whether it is planned, executed or cancelled. Taking one off sets `removed`,
  so it can be reviewed and undone; its network, year, quarter and sampler never change.
- New `calendar_notes`: one comment per network and year.
- Both have row-level security, explicit grants, history and review markers: members read,
  Calendar contributors add and edit, the admin deletes.
- **Approval depends on the year here:** contributors' changes wait for approval only in years
  that are over (Toronto time). `guard_review()` and `audit_change()` now ask the new
  `private.needs_approval()`; every other table works as before.
- Lists: new `calendar_status`; `PUFmetal` in `sampler_media`, unless it is there already.
- New `import_calendar()`: adds entries and comments in one go or not at all, with the rights of
  the person calling it.
- No entries are added by the migration. Tests: `supabase/tests/database/calendar.test.sql`.

## 20261223210000_sites_tile_live

- **Affects:** hub (the Sampling Sites tile), sites.
- The Sampling Sites tile on the Hub is switched to live: sites@0.1.0 is released and deployed.
  Tests: `supabase/tests/database/apps.test.sql`.

## 20261223200000_sites_app

- **Affects:** sites (first version), people, hub (Review page shows the new records).
- New `sites`: every sampling site, kept apart by project. The database builds the site code
  from project, region and number, and checks lists, coordinates and time zone.
- New `site_contacts`: the people who look after a site, with optional first and last days.
  Removed together with their site.
- Both have row-level security, explicit grants, history and review markers: members read,
  Sites contributors add and edit (pending), the admin deletes.
- People: Sites contributors may add people of the kind `site_contact`, pending as usual.
- Projects: the code cannot change once the project has sites.
- No sites are added by the migration. Tests: `supabase/tests/database/sites.test.sql`.

## 20261223170000_contributors_and_review

- **Affects:** hub (Review page), people, and every later app with review markers.
- New role `contributor` between viewer and editor. Every record a contributor adds or
  edits shows at once and is pending. Editors' own changes need no review any more, and
  editors (not only the admin) approve and deny in their own apps.
- New `approve_changes()` and `deny_changes()`: many changes at once, only the ones the
  reviewer saw. Denying stops with code `HH409` rather than undo newer changes unasked.
- `people` gets `needs_review`; `projects.is_locked` is no longer used (kept, not dropped).
- The marker is worked out by the database from the history; nobody can set it by hand.
- `rollback_record()`: earlier pending changes stay pending (before, they were closed
  without a decision), and restoring a person never changes their login. Editors can only
  use it on tables with review markers, so never on roles, lists or the admin role.
- The admin row cannot be deleted; codes of list entries cannot change or be deleted.
- The history policy looks up the reader's apps once per query (faster, same rules).
- `approve_review()` stays for Hub 0.1.0.
- Tests: `supabase/tests/database/review.test.sql`.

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
