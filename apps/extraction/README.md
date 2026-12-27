# extraction

The HAPs Hub Extraction Tracker, served at `https://haps-lab.github.io/haps-hub/extraction/`. Made for a phone at the bench,
also without a connection.

- **Who uses it:** lab members, students and Extraction Tracker viewers (see), contributors (routine work freely; procedures, changes to
  finished batches and to other people's entries wait for approval), editors (everything, approve and deny).
- **Screens:**
  - **Batches** (`#/`): open batches with their progress, finished ones with a search.
  - **Batch** (`#/batch/<id>`): steps by day, or the whole sheet. `#/batch/<id>/samples` changes its samples; `#/entry/<id>` opens one
    box, for links from the Review page.
  - **New batch** (`#/new`).
  - **Procedures** (`#/procedures`, `#/procedure/<id>`, `#/procedures/file`).
- **Tables it owns:** `procedures`, `extraction_batches`, `batch_items`, `batch_entries`, and the views `batch_samples` and `last_vials`
  (history is in `audit_log` under app `extraction`).
- **Tables it reads:** `samples` and `sample_status`, `sites`, `standards`, `projects`, `people` (names), `vocab` (lists `sampler_media`,
  `standard_role`), `audit_log`.
- **Rules kept by the database** (not by these screens): codes and letters, valid steps, one batch per sample, a sample in a batch is
  extracted, what waits for approval, and that an entry sent twice counts once.

## How it works

- `src/queue.ts`: what was entered and is not saved yet, and what the answers of the database do to it. No screens, storage or
  database calls. **Change nothing here without a test.**
- `src/lab.ts`: the one object that knows everything on the screens: starts from the copies on the device, refreshes, keeps and sends
  entries, and takes over what closed windows left. `src/db.ts` is the storage on the device, `src/data.ts` the database.
- `src/logic.ts`: names, progress, steps, procedures from a file. `Sheet` answers what the screens ask about the boxes of a batch.
- `src/pages/BatchPage.tsx` holds the state of an open batch; `StepsView`, `SheetView` and `BoxPanel` show it.
- Colours of samplers and icons of steps are in `src/looks.ts`.

Entries always go through `useEnter()`, never straight to the database: that is what makes them safe without a connection.

## Trying it without a connection

The service worker exists only in the built app: `npm run build -w extraction`, then `npm run preview -w extraction`. Open it once, then
switch the network off in the browser's developer tools and load it again.

Why it works like this: [decision 0021](../../docs/decisions/0021-extraction-tracker.md).
Help for lab members: [docs/user-guides/extraction.md](../../docs/user-guides/extraction.md).

Run locally from the repo root: `npm run dev -w extraction`, then open http://localhost:5179
(sign in there separately from the Hub on port 5173).
