# 0002. One repo, independent apps, each versioned and released on its own

Status: accepted (December 2026)

**Decision.** One repository with npm workspaces: `hub`, `core` and one package per
app under `apps/`. Each has its own semantic version, `CHANGELOG.md`, tags
(`sample-bank@1.4.0`) and GitHub Releases, managed by Changesets. The site is built
from release tags only. If an app's newest release fails to build, the deploy uses
its previous release. Apps share data but need not be deeply integrated (the GAPS
Calendar, for example, is hand-entered and does not read the Sample Bank).

**Why.** Each app can be improved and shipped without touching the others, with a
clear record of what changed and when. One repo keeps one design, one set of helpers
and one set of checks.

**Consequences.** Every pull request that changes a package includes a change note.
`main` is protected. Commits use Conventional Commits with the app as scope.
