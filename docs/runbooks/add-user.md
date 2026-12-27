# Add a user

Until a custom email sender (SMTP) is set up, Supabase can only email members of the
Supabase organization, 2 emails an hour. So logins are created by hand.

1. In the **People** app, add the person with their email and the right kind, if they are not there yet. The kind
   decides what they see: lab members and students see every app, visitors only the apps you give them.
2. Supabase dashboard → project **haps-hub** → **Authentication → Users → Add user →
   Create new user**.
3. Enter their email and a temporary password (at least 12 characters). Tick
   **Auto Confirm User**. Click **Create user**.
4. The database links the login to the person with the same email. If there is none, it creates one as a
   **Visitor**, who sees nothing yet: open the person in People and set the right kind.
   If the login belongs to someone listed with another email, link it under **Logins**.
5. If they add or change things, give them roles in the **People** app: open the person, then under **Apps**
   pick Contributor (their changes wait for approval; the usual choice for students and operators) or Editor
   (can also approve) for each app, or for **All apps** in one click. Visitors also need Viewer for each app they
   may see.
6. Send them the Hub address and the temporary password by a private channel (not
   email in the same message as the address). Ask them to change it under **My account**.

Never add lab members to the Supabase **organization**: that gives them full
database access, bypassing every rule.

To remove someone: in the People app untick **Active** on their record (they keep their history),
then in the dashboard delete or ban their login.
