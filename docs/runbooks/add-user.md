# Add a user

Until a custom email sender (SMTP) is set up, Supabase can only email members of the
Supabase organization, 2 emails an hour. So logins are created by hand.

1. Supabase dashboard → project **haps-hub** → **Authentication → Users → Add user →
   Create new user**.
2. Enter their email and a temporary password (at least 12 characters). Tick
   **Auto Confirm User**. Click **Create user**.
3. The database creates their `people` record automatically (or links the login to an
   existing person with the same email). They have no access yet.
4. Give them roles in the **People** app: open the person (search for their email),
   then under **Apps** pick Viewer, Contributor (their changes wait for approval; the usual choice
   for students and operators) or Editor (can also approve) for each app they need. If the
   login was not linked to the right person (different email), link it under
   **Logins** first.
5. Send them the Hub address and the temporary password by a private channel (not
   email in the same message as the address). Ask them to change it under **My account**.

Never add lab members to the Supabase **organization**: that gives them full
database access, bypassing every rule.

To remove someone: in the People app untick **Active** on their record (they keep their history),
then in the dashboard delete or ban their login.
