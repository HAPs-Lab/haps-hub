# 0008. Nightly backups to a private repo and a daily keep-alive

Status: accepted (December 2026)

**Decision.** A scheduled workflow in the private repo `HAPs-Lab/haps-hub-backups`
dumps the database every night (roles, schema, data) through the session pooler and
commits the files to that repo, so its history holds every night's copy. A second
workflow pings the database daily so the free project never pauses.

**Why.** The free plan has no automatic backups and pauses after a week without activity.

**Consequences.** The backup includes logins (with scrambled passwords), so that repo
must stay private with as few people as possible. Restore is tested every 3 months
following the restore runbook.
