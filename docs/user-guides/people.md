# Using the People app

**Address:** https://haps-lab.github.io/haps-hub/people/ (or the **People** tile on the Hub)

Everyone the lab works with: lab members, students, visitors, site contacts and
partners. A person does not need a login to be listed, so site operators who never sign
in can still be named on samples and batches.

Lab members and students can open it; others need a People role. What you see depends on who you are:

| | Everyone who can open People | Editors | Admin |
| --- | --- | --- | --- |
| Names, initials, organisation, kind | See | Edit | Edit |
| Phone and email of site contacts | See | Edit | Edit |
| Phone and email of everyone else, notes | | Edit | Edit |
| Who has a login, roles, history, **Access** | | See | See |
| Roles, logins, lists, deleting | | | Change |

Your own phone, contact email and organisation are always yours to correct: **My details** on your page, or
**My account** in the Hub.

People who add sampling sites can also add and correct site contacts from there. What contributors change that way
waits for approval by a People editor (see [Review](hub.md#for-editors-review)).

## Finding someone

Type any part of a name, initials or organisation in **Search**, or of an email or phone you can see. Several
words narrow it down; accents do not matter. Click a kind (**Student**, **Partner**...)
to see only those, and again to see everyone. The button next to the search box has
more filters: people who left and, for editors, who has a login.

## A person's page

Contact details, and **In other apps**: the sites they look after, the projects they lead, and the standards and curves
they made. Click one to open it there. Click an email or phone to write or call.

Editors also see their roles, notes and **History**.

## Adding or editing a person

For editors.

- **Kind**: lab members and students with a login see every app, so for someone with a login only the admin
  can change it.
Click **Add**, or **Edit** on a person's page.

- **Initials**: 1 to 4 capital letters, unique across the lab. They start the person's
  standard codes (RP284c), so choose them with care. The app suggests some from the name.
- **Email**: a login created later with the same email is linked to this person by
  itself. Changing it does not change the email someone signs in with.
- **Phone** and **Email** are for editors and the admin. Those of current site contacts are also for everyone who sees
  sites or samples. **Notes** are only for editors and the admin.
- **Active**: switch it off when someone leaves. They keep their history and can no
  longer see any data. Do this rather than deleting them. For someone with a login, only the admin can.

Only the admin can change the admin's own record.

## For the admin

### Roles

Lab members and students with a login are viewers of every app, so they only need a role where they do more. On a
person's page, under **Apps**, choose for each app: **Viewer** (sees), **Contributor** (adds and edits, with
approval: the usual choice for students and operators) or **Editor** (adds, edits and approves). Others can also
have **None**. It saves at once. **All apps** sets the same role everywhere except in People, whose editors see
private details. Apps that are not built yet can get roles ahead
of time. Roles only work for active people with a login.

**Access** shows everyone's apps together: a full icon means editor, a pale one
contributor, and an outline viewer.
Click an app at the top to see only the people who can open it.

### Logins

Logins are still created by hand in the Supabase dashboard (see
[Add a user](../runbooks/add-user.md)). A new login is linked to the person with the
same email. If there is none, a new person is created as a **Visitor**, who sees nothing: set the right kind on
their page.

**Logins** lists them all, with the kind of person and when each was last used. **Link** connects one that
belongs to nobody. **Unlink**, on a person's page, disconnects it: that person then
sees no data when signing in.

### Lists

**Lists** holds the choices the apps offer (kinds of person now; regions, site types and
more as the apps arrive). Click an entry to change its name, description or position, or
switch off **Can be picked** to retire it: records that use it keep it. **Add** makes a
new one. Codes cannot change once created, because records store them.

### Deleting a person

The red bin on a person's page is for entries added by mistake. The app refuses if other
records point to them; edit them and switch **Active** off instead.

### Handing over the admin role

**Logins → Hand over**: choose an active person with a login and type their name to
confirm. You stop being admin straight away, and only the new admin can give it back, so
first give yourself the roles you will still need. Follow the
[hand-over guide](../runbooks/hand-over.md) for the lab accounts.

The database refuses to mark the admin as left or to unlink the admin's login. Hand over
the role first.
