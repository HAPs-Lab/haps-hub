# 0010. Launch scope, direct data entry, and no bulk import without review

Status: accepted (December 2026)

- Launch with GAPS and GAPS-MC only. Other projects use the same tables, kept apart
  by project; each app shows one project at a time.
- Every app lets editors create new entries directly (sites, projects, samples,
  people, standards...). Nothing depends on imports.
- Spreadsheet imports happen only after the admin reviews a preview (row counts,
  mapping, problems found). Legacy sample records get their own plan first.
- Seed data enters the database through reviewed migrations or imports, never as
  files committed to this repo.
