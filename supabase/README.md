# supabase

Database changes for the HAPs Hub, applied to the live project by the
**Migrations** GitHub Action after a pull request is merged.

| Path | What |
| --- | --- |
| `migrations/` | SQL files named `YYYYMMDDHHMMSS_what.sql`. Never edit one after it has been applied; add a new one. |
| `tests/database/` | pgTAP tests (security and history), run by CI on a fresh local database. |
| `config.jsonc` | Settings for the local test database only (the live project is set in the Supabase dashboard). |
| `CHANGELOG.md` | One entry per migration, naming the apps it affects. |

Rules: row-level security and explicit grants on every table (new tables get no
privileges by default); nothing readable by anonymous users
unless a migration grants it on purpose (only the Air Volume Calculator's public
tables, later); no personal or sample data in migrations.
