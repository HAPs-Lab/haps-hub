## What changes

<!-- One or two sentences, in plain words. -->

## App(s)

<!-- hub, core, people, sites, calendar, standards, sample-bank, extraction, air-volume, publications, database -->

## Checklist

- [ ] Branch named `<app>/<short-change>`; commits follow `type(app): ...`
- [ ] A change note is included (`npm run changeset`), or this PR changes no app
- [ ] Database changes are a **new** migration file, with an entry in `supabase/CHANGELOG.md`
- [ ] New tables have row-level security and tests in `supabase/tests/database/`
- [ ] Nothing private: no spreadsheets, sample data, personal details, keys or passwords
