# 0013. Contributors, and approval by editors

- **Date:** 2026-12-23
- **Status:** Accepted. Replaces the roles and locking parts of [0004](0004-roles-locking-review.md);
  the single admin and the full history of every record stay as they are.

## Context

Students and lab operators enter most of the data. Work must never wait for approval,
but nothing should be overwritten for good before a more experienced person has seen it.

## Decision

| Role (per app) | Can |
| --- | --- |
| Viewer | See, search, export |
| Contributor | Also add and edit; every change shows at once, marked **Pending** |
| Editor | Add and edit without review; approve, deny or correct pending changes; restore old versions |
| Admin (one, Hub-wide) | Everything in every app; also roles, lists, logins and deleting |

- Review depends on **who** makes a change, not on whether a record is locked. Locking is gone.
- **Approving is quick for many records.** The Review page groups what one person entered in one
  app on one day. Everything starts ticked; the reviewer unticks what looks wrong.
- **Denying** removes a new record, or puts a changed one back to how it was. The history keeps it all.
- **Only what the reviewer saw is approved.** Anything newer stays pending, and denying asks
  before undoing newer changes.
- **Correct, then approve:** an editor's correction keeps the record pending until they approve it.

## Consequences

- A table takes part by having a `needs_review` column and the `private.guard_review('<app>')` trigger.
- Editors can review only their own app's tables with that column. Roles, lists, logins and the
  admin role can never be changed through a review.
- Existing editors no longer need the admin's approval. People who should be checked get the contributor role.
