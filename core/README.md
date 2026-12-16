# core

Shared code for every HAPs Hub app. Apps import it directly from source.

| Import | What it gives |
| --- | --- |
| `core/design` | Fonts, design tokens (`tokens.css`) and base styles (`base.css`): one warm light theme with frosted-glass cards and a subtle grain (decision 0011). Import once in each app's `main.tsx`. Add `hh-glass` to any other floating panel. |
| `core/auth` | `AuthProvider`, `useAuth`, `SignIn`, `RequireAccess` (sign-in gate per app). |
| `core/ui` | `AppShell` (header, footer with version and "What's new"), `HistoryPanel`, `ReviewBadge`, `LockedBadge`, `Loading`, `Notice`, `useHashRoute`. |
| `core/data` | The Supabase client, row types, role checks (`canView`, `canEdit`), history and review helpers. |

Rules:

- Use the semantic CSS variables (`--color-text`, `--color-primary`...) and the `hh-` classes; do not hard-code colours.
- Role checks in screens only hide buttons. The database enforces the real rules (row-level security).
- The data dictionary is in `docs/data-dictionary.md`, generated from the database.
