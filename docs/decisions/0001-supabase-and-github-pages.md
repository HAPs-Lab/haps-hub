# 0001. Supabase for data and sign-in; GitHub Pages from a public repo

Status: accepted (December 2026)

**Decision.** All data, logins and permissions live in one Supabase project on the
free plan. The apps are static pages served by GitHub Pages from the public repo
`HAPs-Lab/haps-hub`. Both accounts belong to the lab, not to a person, so they can
be handed over.

**Why.** It must stay simple and free. GitHub's free organization plan only serves
Pages from public repositories. A public repo is acceptable because it holds no data
and no key that grants access: people without an account cannot open the apps or
change any data.

**Consequences.** Never commit data or secrets (see SECURITY.md). Free-plan limits
(pausing, no automatic backups, email limits) are handled by decisions 0008 and the
add-user runbook.
