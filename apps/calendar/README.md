# calendar

The HAPs Hub GAPS Calendar app, served at `https://haps-lab.github.io/haps-hub/calendar/`.

- **Who uses it:** lab members, students and Calendar viewers (see, export), contributors and editors (change), editors
  (approve and deny) and the Hub admin (also import).
- **Screens:** one page (`#/`) with every year. `#/entry/<id>` and `#/note/<id>` are the same page
  with that quarter or comment open; the Review page links to them. **Import** (`#/import`, admin)
  adds years from an Excel file, with a preview.
- **Tables it owns:** `calendar_entries`, `calendar_notes` (history is in `audit_log` under app `calendar`).
- **Tables it reads:** `projects` (active networks), `vocab` (lists `sampler_media`,
  `calendar_status`), `audit_log`.
- **Rules kept by the database** (not by these screens): sampler and status must be in the lists;
  one record per network, year, starting quarter and sampler, which never move; contributors'
  changes are pending only in years that are over; only the admin deletes.

## How it works

- `src/logic.ts`: which years show, how bars share lines, export. `src/importing.ts`: reads the
  text of spreadsheet cells for the shared import page (`core/import`). Both without screens or
  database calls, with unit tests.
- `src/useCalendar.ts`: loads everything and saves one small change at a time, in order.
- `src/YearCard.tsx`: a card per year. The quarters are buttons (the tiles); the bars lie on top and
  let clicks through. Comments take one line, with a bubble for the rest.
- `src/CalendarBox.tsx`: the box at a quarter or comment (at the bottom of the screen on phones).
- New samplers in the list `sampler_media` show up by themselves, in violet; colours are in
  `src/Item.tsx`. PDMS is left out for now (`NOT_IN_CALENDAR` in `src/data.ts`).

Why it is one page: [decision 0015](../../docs/decisions/0015-calendar-on-one-page.md).
Help for lab members: [docs/user-guides/calendar.md](../../docs/user-guides/calendar.md).

Run locally from the repo root: `npm run dev -w calendar`, then open http://localhost:5176
(sign in there separately from the Hub on port 5173).
