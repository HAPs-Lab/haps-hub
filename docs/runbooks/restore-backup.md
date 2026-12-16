# Restore a backup

Backups are in the private repo `HAPs-Lab/haps-hub-backups`, folder `backup/`:
`roles.sql`, `schema.sql`, `data.sql`. Every night's copy is in the repo history.

## Test restore (every 3 months)

1. Create a scratch Supabase project (free plans allow 2 projects), or pause and use
   a local database if you have Docker.
2. Download the files of the night you want: in the backups repo, open **History**,
   pick a commit, **Browse files**, download the three files.
3. In a terminal with the scratch project's session pooler connection string
   (keep it out of chat and files):

   ```
   psql "<scratch connection string>" --single-transaction -v ON_ERROR_STOP=1 \
     -f roles.sql -f schema.sql -c "SET session_replication_role = replica" -f data.sql
   ```

4. Sign in to a local copy of the Hub pointed at the scratch project and check a few
   records. Note the date and result in the backups repo README.
5. Delete the scratch project.

## Real restore

Do the same against the live project only after a backup of its current state, and
only with the admin's go-ahead. Supabase's guide: https://supabase.com/docs/guides/platform/migrating-within-supabase
