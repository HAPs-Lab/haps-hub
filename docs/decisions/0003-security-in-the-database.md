# 0003. Security lives in the database

Status: accepted (December 2026)

**Decision.** Row-level security is on for every table, and anonymous users are
refused every read or write of lab data. The browser only ever uses the publishable
key; what it can do is decided by policies based on the signed-in person's roles.
Only the Air Volume Calculator's public tables will be readable without signing in.
Privileged actions (approval, rollback, inviting users) run in database functions or
Edge Functions that check the caller, never with the secret key in a browser.

**Why.** The page code is public and can be changed by anyone in their own browser.
Only the database can enforce who sees and changes what.

**Consequences.** Every new table needs policies and tests in
`supabase/tests/database/`. Screens may hide buttons, but never rely on that.
