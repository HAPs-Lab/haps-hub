# sample-bank

The HAPs Hub Sample Bank app, served at `https://haps-lab.github.io/haps-hub/sample-bank/`.

- **Who uses it:** lab members, students and Sample Bank viewers (see, search, export), contributors (routine work freely; new samples and
  changes to recorded values wait for approval), editors (everything, approve and deny) and the Hub admin (also delete).
- **Screens:**
  - **Shipments** (`#/`): the sites of a year with their samples, counts by status, choosing many.
  - **Site** (`#/site/<id>`, `#/site/<id>/<year>`): what came in a parcel, and everything else from the site.
  - **Samples** (`#/samples`): search, filters, choosing many, export.
  - **Table** (`#/table`): a year as a bar per sample, changed in place.
  - **Add samples** (`#/add`): a year of a sampler, or a single sample.
  - **Sample** (`#/sample/<id>`, `#/event/<id>`): one sample, for links from the Review page.
- **Tables it owns:** `samples`, `sample_events`, and the view `sample_status` (history is in `audit_log` under app `sample-bank`).
- **Tables it reads:** `projects`, `sites`, `site_contacts`, `people` (and `people_details()`), `vocab` (lists `sampler_media`, `storage_place`,
  `not_received_reason`, `region`, `site_type`), `audit_log`.
- **Rules kept by the database** (not by these screens): codes are built from the site, quarter, year, sampler and letter,
  and are unique; status and freezer follow from the events; what waits for approval; a parcel is saved whole or not
  at all; the code of a site with samples cannot change.

## How it works

- `src/logic.ts`: names, letters, likely mistakes, search, planning a year, size of the cards. No screens or
  database calls, with unit tests.
- `src/bankState.ts` loads the lists once and keeps what the pages share (network and year, chosen samples).
  `src/bank.ts` has the hooks: `useSamples` loads the samples of a page, `useActions` changes them and offers "Undo".
- `src/ActionForm.tsx`: "What happened?", the same for one sample and for many. A new kind of event needs an entry
  in `core/data/samples.ts`, `src/looks.ts` and `possibleEvents()`, and in the check of the database.
- `src/Details.tsx`: everything about one sample, beside the lists or alone.
- New freezers and reasons in the lists show up by themselves. A new sampler does too; its colour is in `src/looks.ts`.

Why it works like this: [decision 0019](../../docs/decisions/0019-sample-bank.md).
Help for lab members: [docs/user-guides/sample-bank.md](../../docs/user-guides/sample-bank.md).

Run locally from the repo root: `npm run dev -w sample-bank`, then open http://localhost:5178
(sign in there separately from the Hub on port 5173).
