# 0006. All controlled lists in one table

Status: accepted (December 2026)

**Decision.** Every list (regions, site types, statuses, sampler media, calendar tags,
sample kinds and statuses, storage locations, standard kinds and roles, solvents,
step results, person kinds) lives in the `vocab` table, edited by the admin. A list
can be shared or belong to one project: GAPS and GAPS-MC use the UN regional groups
(AF, AS, EE, GR, WE) and site types (BG, RU, UR, AG, PO); other projects may use
their own lists or none. Storage locations start as a temporary list. Lists are added
by the migration of the app that first needs them.

**Why.** Adding a sampler type or a network must not need a code change.

**Consequences.** Coded columns are checked against `vocab` by a trigger. Retired
entries are made inactive, not deleted, so old records stay valid.
