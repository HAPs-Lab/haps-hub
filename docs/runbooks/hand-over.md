# Hand over the accounts and the admin role

1. **GitHub:** the new person becomes an owner of the HAPs-Lab organization
   (HAPs-Lab → People → Invite member → Owner). Update `.github/CODEOWNERS` in a pull request.
2. **Supabase:** in the lab Supabase organization, invite the new person as Owner
   (Organization settings → Team). Remove the old owner when done.
3. **Hub admin:** the new person needs a login and an active `people` record. The
   current admin opens **People → Logins and admin → Hand over the admin role** (or a
   reviewed migration). First give yourself the roles you still need afterwards: the
   change takes effect immediately, is recorded, and only the new admin can undo it.
4. **Secrets:** rotate the database password and access token (rotate-keys.md) so the
   old holder's copies stop working.
5. Hand over the password-manager entry "HAPs Hub keys".
