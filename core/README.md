# core

Shared code for every HAPs Hub app. Apps import it directly from source.

| Import | What it gives |
| --- | --- |
| `core/app` | `mountApp(<MyApp />)`: starts an app with the shared styles and sign-in. With `{ offline: true }` it also opens without a connection. |
| `core/vite/app` | `hapsApp(pkg, { port, envDir })`: the whole `vite.config.ts` of an app, with the content security policy. `offline: 'Name'` keeps the app's files on the device and makes it installable; it needs `icon-180.png`, `icon-192.png` and `icon-512.png` in `public/`. |
| `core/auth` | `RequireAccess` (sign-in gate per app), `useAuth`. |
| `core/ui` | `AppShell` (header, tabs, footer; `status` for something always in sight next to the account), `List` and `ListItem`, `Button`, `IconButton`, `BackLink`, `Segmented`, `Switch`, `Dialog`, `useConfirm`, `useLeaveGuard` (asks before a half-filled form is left), `Disclosure`, `Log`, `HistoryPanel`, `PendingBar` and `PendingChip` (approval), `useReview`, `Pick`, `Checkbox`, `Avatar`, `AppBadge`, `Chip`, `Notice`, `Empty`, `Skeleton`, `When`, `useLoad`, `DateField` (a day, picked in a calendar), `OpenIn` (small button to a record in another app; hidden from people who cannot open it), `Popover` (small window next to a button), `SidePanel` (details beside the page), `ToastProvider` and `useToast` (what was just done, with Undo; put the provider above `AppShell`). |
| `core/import` | `ImportPage`: choose an Excel file, preview, confirm. The app gives the columns it knows, a function that checks the rows, and one that saves them. For the admin only. |
| `core/ui/icons` | The icons in use. Add new ones here. |
| `core/data` | The Supabase client, row types, role checks, history and review, `updateRecord` (saves only what changed, never over someone else's edit), `friendlyError`, `fetchAll` (every row, past the 1,000 the database returns at a time), days without time zones (`today`, `addDays`, `daysBetween`, `dayText`), `fetchLinkedNames` (names instead of internal keys in histories; add new linking columns in `data/linked.ts`), `downloadCsv`, `fetchPeople` (names) and `fetchPeopleWithDetails` (also phone and email, of those whose details the person may see). |
| `core/design` | Fonts, colours (`tokens.css`) and base styles (`base.css`). Loaded by `mountApp`. |

## Making a new app look right

1. Give it a colour and an icon in `ui/looks.ts`. `AppShell app="..."` then colours the whole app.
2. Build screens from the components above; add app styles only for what is missing.
3. Any element can switch colour with `data-tone="green"` (or the `tone` prop). Red only deletes.
4. Show records as cards with one short line; put details behind a click. See
   [decision 0012](../docs/decisions/0012-bright-icon-led-design.md).
5. Use the shared measures, never your own numbers: `--control` (height of buttons and inputs),
   `--lead` and `--gap` (icon column), `--card-pad`, `--radius-*`, `--text-*`, `--space-*`.
   `hh-title` starts every page, `hh-head` starts a card with an icon, `hh-facts` lists icon and text.
6. Put `PendingBar` at the top of a record's page and `PendingChip` on its card, and add the
   record's page to `RECORD_PAGES` in `ui/links.ts` so the Review page can open it.

Rules:

- Use the CSS variables (`--color-text`, `--tone`...) and the `hh-` classes; do not hard-code colours.
- Role checks in screens only hide buttons. The database enforces the real rules (row-level security).
- Never `select('*')` from `people`: the database refuses it. Use `PERSON_COLUMNS` or the functions above.
- The data dictionary is in `docs/data-dictionary.md`, generated from the database.
