# Security

## Reporting a problem

If you find a way to see or change lab data without the right account or role,
do not open a public issue. Contact the HAPs Hub admin directly, or use GitHub's
"Report a vulnerability" (private) on this repository.

## How the Hub is protected

- This repository and the website files are public. They contain no data and no key
  that grants access.
- All data lives in Supabase. **Row-level security is on for every table**: the
  database decides what each signed-in person may read or change, by role, whatever
  the page code does. Anonymous visitors can read nothing (only the public calculator
  tables, once they exist, will be readable without signing in).
- Sign-up is closed. Only the admin creates accounts.
- Every change is recorded in a history (`audit_log`) that nobody can edit.

## What may appear in code

Only the Supabase **Project URL** and the **publishable key** (`sb_publishable_...`),
read from `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`. Locally they live in
`.env.local`, which git ignores.

## What must never be committed or pasted anywhere public

- The secret key (`sb_secret_...`) or the legacy `service_role` key: they bypass all security.
- The database password, the access token (`sbp_...`), or any connection string.
- Spreadsheets, sample data, names, emails or phone numbers of real people.

Secrets live only in GitHub Actions **secrets** and the admin's password manager.
If one leaks, rotate it at once: see [docs/runbooks/rotate-keys.md](docs/runbooks/rotate-keys.md).

## Shared web address

All HAPs-Lab GitHub Pages sites share the address `haps-lab.github.io`, so pages
published there can read each other's stored sign-in. Only publish trusted lab code
under the HAPs-Lab organization.
