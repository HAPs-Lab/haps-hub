-- Run once after restoring a backup into a new Supabase project
-- (docs/runbooks/restore-backup.md). Safe to run again.
--
-- The nightly backup leaves out triggers on Supabase's own auth tables. Without
-- this one, new logins would no longer be linked to a person automatically.
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.handle_new_auth_user();
