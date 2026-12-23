# 0004. One admin, per-app roles, locked records with review markers

Status: accepted (December 2026); roles, locking and review superseded by [0013](0013-contributors-and-approval.md)

**Decision.** There is one Hub-wide admin. Other people get viewer or editor per app.
Some records lock when they reach a settled state (sites, networks, standards and
procedures once saved; samples once received; batches once finished). An editor's
change to a locked record saves and shows at once, with a "Needs review" marker until
the admin approves it or rolls it back. Every record keeps a full history (who, when,
old and new values). Adding sample events never needs review.

**Why.** Work must never wait for approval, but shared reference records need a
second look, and the lab needs a trustworthy record of changes.

**Consequences.** History is written by a database trigger and cannot be edited.
The admin role can be handed over by changing one row (`hub_admin`).
