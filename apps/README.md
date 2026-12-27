# apps

One folder per app, each its own package with its own version and changelog
(`apps/<name>/package.json`, `apps/<name>/CHANGELOG.md`). Copy the structure of
`hub/` to start a new app, set `"haps": { "path": "<name>" }` in its package.json
and `base: '/haps-hub/<name>/'` in its vite.config.ts.

Built: [people](people/), [sites](sites/), [calendar](calendar/), [standards](standards/),
[sample-bank](sample-bank/), [extraction](extraction/). Planned, in build order: air-volume, publications.
