# apps

One folder per app, each its own package with its own version and changelog
(`apps/<name>/package.json`, `apps/<name>/CHANGELOG.md`). Copy the structure of
`hub/` to start a new app, set `"haps": { "path": "<name>" }` in its package.json
and `base: '/haps-hub/<name>/'` in its vite.config.ts.

Built: [people](people/). Planned, in build order: sites, calendar, standards, sample-bank,
extraction, air-volume, publications.
