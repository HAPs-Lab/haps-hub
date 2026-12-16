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
- **One session for all apps:** the sign-in is stored by the browser for the whole
  site, so signing in once covers every app.

## Data model (foundation)

See [data-dictionary.md](data-dictionary.md) for every column.

| Table | Purpose |
| --- | --- |
| `people` | Everyone, with or without a login (operators who never sign in still exist). |
| `apps` | The Hub's apps: tiles and role targets. |
| `app_roles` | Viewer or editor per person per app. |
| `hub_admin` | The single Hub-wide admin (one row). |
| `projects` | Networks and projects (GAPS, GAPS-MC; later others). |
| `vocab` | Every controlled list, shared or per project. |
| `audit_log` | History of every change, with review status. |

Later apps add their own tables (sites, calendar entries, standards, samples,
batches, calculator parameters, publications) following the same rules.

## Rules every table follows

1. Internal `id` (uuid) that never changes; readable codes are separate and can be corrected.
2. `created_at/by`, `updated_at/by` set by the database (`private.set_standard_columns`).
3. History trigger (`private.audit_change`) writes the whole record before and after each change.
4. Row-level security on, and explicit grants: new tables get no privileges by default,
   so each migration grants `authenticated` exactly the commands the table needs.
   Nothing is granted to anonymous users unless deliberately public.
5. Coded values checked against `vocab` (`private.check_vocab`).
6. Tables with settled records add `is_locked` and `needs_review` and the
   `private.guard_review` trigger.

## Roles, locking and review

- **Viewer:** sees and searches an app's records and exports them.
- **Editor:** adds and edits records in that app.
- **Admin (one, Hub-wide):** everything, plus approving flagged edits, rolling back,
  editing lists and giving roles.
- An editor's change to a **locked** record saves and shows at once and the record
  gets a "Needs review" marker. The admin approves (`approve_review`) or rolls back
  (`rollback_record`); both are recorded. Only the admin can unlock or clear a marker.
- Lock points: sites, networks, standards and procedures once saved; samples once
  received; batches once finished. Adding sample events never needs review.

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
