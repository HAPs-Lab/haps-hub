# Restore a backup

Backups are in the private repo `HAPs-Lab/haps-hub-backups`, folder `backup/`:
`roles.sql`, `schema.sql`, `data.sql`. Every night's copy is in the repo history.
They hold every Hub table and every login. Signed-in sessions are left out on
purpose, so after a restore everyone signs in again.

## Test restore (every 3 months)

1. Create a scratch Supabase project (free plans allow 2 projects), or use a local
   database if you have Docker.
2. Download the files of the night you want: in the backups repo, open **History**,
   pick a commit, **Browse files**, download the three files.
3. In a terminal, in the folder of this repo, with the scratch project's session
   pooler connection string (keep it out of chat and files):

   ```
   psql "<scratch connection string>" --single-transaction -v ON_ERROR_STOP=1 \
     -f roles.sql -f schema.sql -c "SET session_replication_role = replica" -f data.sql
   psql "<scratch connection string>" -v ON_ERROR_STOP=1 -f supabase/restore/after-restore.sql
   ```

   The second command puts back the trigger that links new logins to people, which
   backups cannot include.
4. Sign in to a local copy of the Hub pointed at the scratch project and check a few
   records. Note the date and result in the backups repo README.
5. Delete the scratch project.

## Real restore

Do the same against a new project (or the live one, after a backup of its current
state), and only with the admin's go-ahead. Then also:

1. **Tell the Supabase tool which migrations the database already has.** Backups do not
   include that list; without this step the next migration run would try to create
   everything again and fail. For every file in `supabase/migrations`, up to the
   night of the backup:

   ```
   npx supabase migration repair --remote --status applied <date number of the file>
   ```

2. For a new project: turn sign-up off (**Authentication → Sign In / Providers →
   Allow new users to sign up**), then update the project ID, URL, key and connection
   string everywhere listed in [rotate-keys.md](rotate-keys.md).
3. Run **Migrations**, **Deploy**, **Backup** and **Keep alive** by hand and check each is green.

Supabase's guide: https://supabase.com/docs/guides/platform/migrating-within-supabase
