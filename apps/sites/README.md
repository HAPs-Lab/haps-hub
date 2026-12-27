# sites

The HAPs Hub Sampling Sites app, served at `https://haps-lab.github.io/haps-hub/sites/`.

- **Who uses it:** lab members, students and Sites viewers (see, search, export), contributors (add and edit, waiting
  for approval), editors (add, edit, approve and deny) and the Hub admin (also import and delete).
- **Screens:**
  - **One tab per project** (`#/p/<code>`): cards or a map, search, filters by type, region and
    status, and export to CSV.
  - **Site** (`#/site/<id>`): codes, place, local time, small map, contacts, history. **Edit**
    (`#/site/<id>/edit`) and **Add** (`#/new/<project code>`).
  - **Contact** (`#/contact/<id>`): the contact's site with the contact open; used by the Review page.
  - **Projects** (`#/projects`, `#/project/<id>`): networks and projects; add and edit.
  - **Import** (`#/import`, admin): sites from an Excel file, with a preview.
- **Tables it owns:** `sites`, `site_contacts`, `projects` (history is in `audit_log` under app `sites`).
- **Tables and functions it reads:** `people`, `people_details()`, `vocab` (lists `region`, `site_type`, `site_status`), `audit_log`.
- **Rules kept by the database** (not by these screens): the site code is always project code +
  region + number (`GAPS_AF04`), or a typed code for projects without regions; codes are unique;
  region, type and status must be in the lists; the time zone must exist; a project with sites
  keeps its code; contributors' changes are pending; only the admin deletes. Sites contributors
  may add people of the kind "Site contact" and correct their name, organisation, phone and email, and no others.
  That waits for a People editor; what Sites editors do with contacts does not.

## How it works

- `src/logic.ts`, `src/place.ts`, `src/importing.ts`: rules without screens or database calls,
  with unit tests. `importing.ts` checks spreadsheet rows for the shared import page (`core/import`).
- **Time zones** are looked up from the coordinates (`@photostructure/tz-lookup`). Near borders
  and at sea the lookup can give the neighbour's zone, so the result is checked against the
  zones of the site's country (`src/countries.ts`) and the closest fitting one is used.
- **Map:** `src/map/`, drawn from Natural Earth outlines bundled with the app (`world-atlas`):
  a small file for the world, a detailed one when zooming in. No map service is contacted.
  See [decision 0014](../../docs/decisions/0014-sites-map-and-import.md).

Help for lab members: [docs/user-guides/sites.md](../../docs/user-guides/sites.md).

Run locally from the repo root: `npm run dev -w sites`, then open http://localhost:5175
(sign in there separately from the Hub on port 5173).
