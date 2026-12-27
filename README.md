# HAPs Hub

The internal web hub of the HAPs Lab (Hazardous Air Pollutants), serving the GAPS
and GAPS-MC passive air sampling networks: one landing page plus independent apps
that share one look, one set of core helpers and one database.

**Site:** https://haps-lab.github.io/haps-hub/ (sign-in required; accounts are created by the admin)

This code is public; the data is not. Every read and write goes to the lab's
Supabase project as the signed-in person, and the database's row-level security
decides what they may see or change. Visitors without an account see only the
sign-in screen (and, once built, the public Air Volume Calculator).

## Apps

| App | Folder | Status |
| --- | --- | --- |
| Hub | [`hub/`](hub/) | Live |
| People | [`apps/people/`](apps/people/) | Live |
| Sampling Sites | [`apps/sites/`](apps/sites/) | Live |
| GAPS Calendar | [`apps/calendar/`](apps/calendar/) | Live |
| Standards | [`apps/standards/`](apps/standards/) | Live |
| Sample Bank | [`apps/sample-bank/`](apps/sample-bank/) | Live |
| Extraction Tracker | [`apps/extraction/`](apps/extraction/) | Built; on the Hub after its first release |
| Air Volume Calculator | `apps/air-volume/` | Planned (public, no sign-in) |
| Publication Library | `apps/publications/` | Planned |
| GAPS Globe | [separate repo](https://github.com/HAPs-Lab/gaps-globe) | Linked |

Shared code is in [`core/`](core/); database changes are in [`supabase/`](supabase/).

## Run it on your computer

Needs Node.js 22 or newer.

1. Copy `.env.example` to `.env.local` and fill in the Project URL and the
   **publishable** key (`sb_publishable_...`) from Supabase. Never any other key.
2. `npm install`
3. `npm run dev`, then open http://localhost:5173 (the Hub). Each app runs on its own
   port: `npm run dev -w people` opens the People app on http://localhost:5174, `-w sites` Sampling Sites on 5175,
   `-w calendar` the GAPS Calendar on 5176, `-w standards` Standards on 5177, `-w sample-bank` the Sample Bank on 5178,
   `-w extraction` the Extraction Tracker on 5179.

Other commands: `npm run check` (type check, lint, tests, build), `npm run changeset` (add a change note).

## Documentation

- [CONTRIBUTING.md](CONTRIBUTING.md): branches, commit messages, change notes, releases
- [SECURITY.md](SECURITY.md): what must never be committed, and how to report a problem
- [docs/architecture.md](docs/architecture.md): how the pieces fit
- [docs/data-dictionary.md](docs/data-dictionary.md): every table, column and list (generated)
- [docs/decisions/](docs/decisions/): why things are the way they are
- [docs/runbooks/](docs/runbooks/): step-by-step admin tasks
- [docs/user-guides/](docs/user-guides/): help for lab members
- [CHANGELOG.md](CHANGELOG.md): index of each app's release notes

## Licence

All rights reserved. See [LICENSE](LICENSE).
