# Contributing

## The short version

1. Make a branch named for the app and the change: `sample-bank/add-freezer-filter`.
2. Commit with [Conventional Commits](https://www.conventionalcommits.org/), app as scope:
   `feat(sample-bank): filter by freezer`, `fix(calendar): quarter labels`, `docs(hub): ...`.
3. Add a change note: `npm run changeset`, pick the packages you changed, choose
   patch (fix), minor (feature) or major (breaking), and write one line for the release notes.
4. Open a pull request. Checks must pass: type check, lint, tests, build, change note,
   and (for database changes) migrations and security tests on a fresh database.
5. The admin merges. `main` is protected: nothing lands without a pull request and passing checks.

## Releases

- Merged change notes pile up in a **"Version packages"** pull request kept up to date
  by the Release workflow.
- Merging it bumps versions, writes each package's `CHANGELOG.md`, tags each released
  package (`hub@0.2.0`), creates a GitHub Release per package and deploys the site.
- The site is built from release tags only, so unreleased work never reaches it.
- Versions follow [semantic versioning](https://semver.org/): 1.4.0 → 1.4.1 fix,
  1.5.0 feature, 2.0.0 a change that breaks how people work with the app or its data.
- A change to `core` also bumps (patch) every package that depends on it, so a fix there
  reaches the site with the next release.
- The "Version packages" pull request only changes versions and changelogs. Wait for its
  checks to turn green, then merge it like any other.
- Dependabot pull requests need no change note: library updates reach the site with each
  app's next release.

## Database changes

- One new file per change in `supabase/migrations/`, named `YYYYMMDDHHMMSS_what.sql`
  (`npx supabase migration new what`). Never edit a migration that has been applied.
- Every table: row-level security, **explicit grants** to `authenticated` (new tables get
  nothing by default), standard columns, history trigger, comments on the table and each
  column (they feed the data dictionary). If contributors write to it: a `needs_review`
  column, the `private.guard_review('<app>')` trigger, and insert and update policies for
  `has_app_role('<app>', 'contributor')`. The select policy uses `has_app_role('<app>')`, so that only people
  who can open the app read its data.
- Every view: `with (security_invoker = true)`, explicit grants, comments on what it adds.
- Every function in `public`: `revoke all on function ... from public, anon`, then grant
  execute to `authenticated` only if the apps call it.
- Add tests to `supabase/tests/database/` and an entry to `supabase/CHANGELOG.md`
  naming the apps affected.
- If the data dictionary check fails, download the `data-dictionary` artifact from
  the failed run and commit it as `docs/data-dictionary.md`.
- Merging applies the migration to the live database (Migrations workflow). Migrations
  apply before the next app release, so keep them compatible with the released apps.

## Never commit

Spreadsheets, sample data, names or phone numbers of real people, keys, passwords,
tokens or connection strings. See [SECURITY.md](SECURITY.md).
