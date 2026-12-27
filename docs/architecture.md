# Architecture

```
 Browser ──(sign-in, data, as the person)──► Supabase project "haps-hub"
    ▲                                         ├─ Auth (invite-only logins)
    │ static files                            ├─ Postgres + row-level security
 GitHub Pages ◄── Deploy workflow ◄── tags    └─ history (audit_log)
 haps-lab.github.io/haps-hub/                       ▲            ▲
                                                    │            │
              Migrations workflow ──────────────────┘            │
              (supabase/migrations, on merge)                     │
                                                                  │
 HAPs-Lab/haps-hub-backups (private): nightly dump, daily ping ───┘
```

## Pieces

- **Hosting:** GitHub Pages from the public repo `HAPs-Lab/haps-hub`. The Hub is at
  `/haps-hub/`, each app at `/haps-hub/<app>/`. GAPS Globe stays in its own repo and is linked.
- **Data, sign-in and permissions:** one Supabase project (free plan) owned by a lab
  account. Nothing private is built into the pages; every request carries the
  person's sign-in and the database applies row-level security.
- **Front end:** Vite + TypeScript + React. Each app is its own npm workspace package
  with its own version; all share `core/` (design tokens, UI, auth, data helpers).
  Pages use `#/` routes so reloads work on GitHub Pages.
- **Without a connection:** only the Extraction Tracker works then. It keeps its files (service worker), copies of what it
  shows and entries that are not sent yet on the device ([decision 0021](decisions/0021-extraction-tracker.md)).
- **One session for all apps:** the sign-in is stored by the browser for the whole
  site, so signing in once covers every app.

## Data model (foundation)

See [data-dictionary.md](data-dictionary.md) for every column.

| Table | Purpose |
| --- | --- |
| `people` | Everyone, with or without a login (operators who never sign in still exist). |
| `apps` | The Hub's apps: tiles and role targets. |
| `app_roles` | Viewer, contributor or editor per person per app. Lab members and students see every app without a row. |
| `hub_admin` | The single Hub-wide admin (one row). |
| `projects` | Networks and projects (GAPS, GAPS-MC; later others). |
| `vocab` | Every controlled list, shared or per project. |
| `audit_log` | History of every change, with review status. |

Added by the apps:

| Table | App | Purpose |
| --- | --- | --- |
| `sites` | Sampling Sites | Every sampling site, kept apart by project; its code is built by the database. |
| `site_contacts` | Sampling Sites | Who looks after a site, now and in the past. |
| `calendar_entries` | GAPS Calendar | What each network deploys in every quarter, planned and past. Not linked to samples. |
| `calendar_notes` | GAPS Calendar | One comment per network and year. |
| `standards` | Standards | Stock solutions, mixes and dilutions, one per preparation, with their vials and recipe. Concentrations are computed, not stored ([decision 0016](decisions/0016-standards-recipes-and-vials.md)). |
| `calibration_curves` | Standards | Calibration curves, one per preparation, with what went into each vial ([decision 0017](decisions/0017-calibration-curves.md)). |
| `chemicals` | Standards | Every chemical the lab works with; shared by later apps. |
| `samples` | Sample Bank | Samples, field blanks and lab blanks, with their code and the dates on their label. |
| `sample_events` | Sample Bank | What happened to each sample. The view `sample_status` works out its status and freezer from them ([decision 0019](decisions/0019-sample-bank.md)). |
| `procedures` | Extraction Tracker | Ways of extracting, with their steps by day. |
| `extraction_batches` | Extraction Tracker | Samples extracted together, with their own copy of the steps ([decision 0021](decisions/0021-extraction-tracker.md)). |
| `batch_items` | Extraction Tracker | The samples and lab blanks of a batch, numbered. The view `batch_samples` adds what they are called. |
| `batch_entries` | Extraction Tracker | One box of the batch sheet: a step of a sample, with vial, volume, person and day. |

Later apps add their own tables (calculator parameters, publications) following the same rules.

## Rules every table follows

1. Internal `id` (uuid) that never changes; readable codes are separate and can be corrected.
2. `created_at/by`, `updated_at/by` set by the database (`private.set_standard_columns`).
3. History trigger (`private.audit_change`) writes the whole record before and after each change.
4. Row-level security on, and explicit grants: new tables get no privileges by default,
   so each migration grants `authenticated` exactly the commands the table needs.
   Nothing is granted to anonymous users unless deliberately public.
5. Coded values checked against `vocab` (`private.check_vocab`).
6. Tables that contributors write to have a `needs_review` column and the
   `private.guard_review('<app>')` trigger, which keeps the marker equal to "something in this
   record's history is pending".
7. Values that follow from others are not stored but worked out in views. Views use
   `security_invoker`, so the row-level security of their tables applies, and are granted like tables.

8. Data of an app is readable with `private.has_app_role('<app>')`. Only what every app needs (names of people,
   projects, lists) uses `private.is_member()`.
9. Sensitive columns are left out of the grants and given by a function that checks who asks. So far:
   `people` and `people_details()`.

## Roles and review

- **Lab members and students** with a login are viewers of every app, without a role
  ([decision 0020](decisions/0020-levels-of-access.md)). Everyone else needs a role per app.
- **Viewer:** sees and searches an app's records and exports them.
- **Contributor:** also adds and edits. Every change saves and shows at once, marked as pending.
  In the GAPS Calendar this holds only for years that are over; planning is free
  ([decision 0015](decisions/0015-calendar-on-one-page.md)). In the Sample Bank routine work is free: only
  new samples and changes to recorded values wait ([decision 0019](decisions/0019-sample-bank.md)). The Extraction
  Tracker works the same way ([decision 0021](decisions/0021-extraction-tracker.md)).
- **Editor:** adds and edits without review; approves (`approve_changes`), denies
  (`deny_changes`) and restores old versions (`rollback_record`) in that app.
- **Admin (one, Hub-wide):** everything in every app, plus lists, roles, logins and deleting.
- Approving and denying take the exact changes the reviewer saw; newer ones stay pending.
  See [decision 0013](decisions/0013-contributors-and-approval.md).

## Releases and deploys

See [CONTRIBUTING.md](../CONTRIBUTING.md). Changesets versions each package; the
Deploy workflow builds each app from its latest release tag, falling back to the
previous release if a build fails.

## Free-plan limits and how they are handled

| Limit | Handling |
| --- | --- |
| Project pauses after 7 idle days | Daily keep-alive ping from `haps-hub-backups` |
| No automatic backups | Nightly dump committed to the private `haps-hub-backups` repo |
| Built-in email reaches only org members, 2/hour | Admin creates logins by hand with temporary passwords until custom SMTP is set up |
| 500 MB database, 1 GB storage | Plenty for records; large files stay out of the database |
