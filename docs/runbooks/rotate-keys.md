# Rotate keys, passwords and tokens

Do this at once if a secret may have leaked, and when someone with access leaves.

| What | Where to make a new one | Where to update it |
| --- | --- | --- |
| Publishable key | Supabase → Project Settings → API Keys → create new publishable key, then delete the old one | haps-hub variable `VITE_SUPABASE_PUBLISHABLE_KEY`; haps-hub-backups variable `SUPABASE_PUBLISHABLE_KEY`; your `.env.local`; then run the Deploy workflow |
| Secret key (should never be used) | Same page → roll it | Nowhere: nothing should use it |
| Database password | Supabase → Project Settings → Database → Reset database password | haps-hub secret `SUPABASE_DB_PASSWORD`; haps-hub-backups secret `SUPABASE_DB_URL` (the password is inside the string) |
| Access token (`sbp_...`) | Supabase avatar → Account preferences → Access Tokens: generate new, revoke old | haps-hub secret `SUPABASE_ACCESS_TOKEN` |

GitHub: repo → **Settings → Secrets and variables → Actions** → click the name → update.

After rotating, run the **Migrations** workflow (Actions → Migrations → Run workflow)
and the **Backup** workflow in the backups repo by hand to confirm the new values work.
