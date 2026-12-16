# Using the People app

**Address:** https://haps-lab.github.io/haps-hub/people/ (or the **People** tile on the Hub)

The People app lists everyone the lab works with: lab members, students, visitors,
site contacts and partners. A person does not need a login to be listed, so site
operators who never sign in can still be named on samples and batches.

To open it you need a People role. **Viewers** can see and search; **editors** can also
add and edit people.

## Finding someone

Type in **Search**: any part of a name, initials, email, organisation or phone. Several
words narrow the search ("prats canada"). Accents do not matter. Use **Kind**, **Status**
(active, left or everyone) and **Login** to filter. Click a name to open the person.

## A person's page

Shows their details, their role in each app, and the **History**: every change to the
record, who made it and when, with the old and new values. **Role changes** lists when
roles were given, changed or removed.

## Adding or editing a person (editors)

Click **Add a person**, or **Edit** on a person's page.

- **Full name** is required.
- **Initials**: 1 to 4 capital letters, unique across the lab. They start the person's
  standard codes (RP284c), so choose them with care. The app suggests initials from the
  name; click **Use RP** (for example) to take the suggestion. If initials are already
  used, the app says by whom.
- **Email**: if the admin later creates a login with the same email, the login is linked
  to this person automatically. For someone who already has a login, changing this email
  does not change the email they sign in with.
- **Phone** and **Organisation** are visible to everyone with access to the Hub.
- **Active**: untick when someone leaves. They keep their history and can no longer see
  any data. Do this rather than deleting them.

Only the admin can change the admin's own record.

## For the admin

### Roles

On a person's page, under **Access to apps**, pick **No access**, **Viewer** or
**Editor** for each app. It saves at once. Apps marked "Coming soon" can get roles ahead
of time. Roles only work for people who have a login and are active. The **Access** page
shows everyone with a login against every app (E editor, V viewer).

### Logins

Logins are still created by hand in the Supabase dashboard (see the
[Add a user](../runbooks/add-user.md) guide). A new login is linked to the person with
the same email, or a new person is created for it.

**Logins and admin** lists every login, when it was created and when it last signed in.
A login that is not linked to anyone can be linked to a person there, or from the
person's page (**Login → Link login**). **Unlink login** removes the link: the person
then sees no data when signing in.

### Lists

**Lists** shows the controlled lists the apps pick from (person kinds now; regions,
site types and more as the apps arrive). You can change a label, description or order,
add an entry, or untick **Active** to retire an entry so it can no longer be picked
(records that use it keep it). Codes cannot be changed once created, because records
store them. Each entry has its own **History**.

### Deleting a person

**Delete (entry made by mistake)** on a person's page removes someone added in error.
The app refuses if other records point to them (for example records they created);
mark them as left instead.

### Handing over the admin role

**Logins and admin → Hand over the admin role**: choose an active person with a login,
type their name to confirm. You stop being admin straight away, and only the new admin
can give it back, so first give yourself the roles you will need afterwards on your own
person page. Follow the [hand-over guide](../runbooks/hand-over.md) for the lab accounts.

To keep the Hub from losing its admin, the database refuses to mark the admin as left
or to unlink the admin's login. Hand over the role first.
