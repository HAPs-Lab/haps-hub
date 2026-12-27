# people

The HAPs Hub People app, served at `https://haps-lab.github.io/haps-hub/people/`.

- **Who uses it:** lab members, students and People viewers (see and search), editors (private details, add, edit,
  approve and deny) and the Hub admin (roles, lists, logins, admin hand-over).
- **Screens:**
  - **People** (`#/`): list with search (name, initials, email, organisation, phone)
    and filters by kind, status (active or left) and login.
  - **Person** (`#/person/<id>`): details, what they have to do with in other apps, and for editors their
    roles, private details and history; login (admin). **Edit** (`#/person/<id>/edit`) and
    **Add** (`#/new`).
  - **Access** (`#/access`): who can open which app, one row per person with a login. For editors.
  - **Lists** (`#/lists`, admin): the controlled lists in `vocab`. Labels, descriptions,
    order and active can change; codes cannot.
  - **Logins** (`#/admin`, admin): every login with its last sign-in, linking
    logins to people, and handing the admin role to someone else.
- **Tables it owns:** `people`, `app_roles`, `hub_admin`, `vocab` (history of all four
  is in `audit_log` under app `people`).
- **Tables and functions it reads:** `apps`, `projects`, `audit_log`, `my_access()`,
  `people_details()` (phone, email, notes and logins, for those who may see them), `admin_logins()` (admin only),
  and `sites`, `site_contacts`, `standards`, `calibration_curves` for the links on a person's page.
- **Rules kept by the database** (not by these screens): only People editors add and edit
  people, besides site contacts, which Sites contributors add and correct; only the admin links logins,
  gives roles, changes the kind or Active of someone with a login, edits lists, deletes people and
  hands over the admin role; phone, email, notes and logins cannot be read from the table; the admin's own record cannot be marked as left or lose its
  login; initials are unique, 1 to 4 capital letters.
- **Not in this version:** inviting people by email (needs a custom email sender; logins
  are created by hand, see `docs/runbooks/add-user.md`).

Help for lab members: [docs/user-guides/people.md](../../docs/user-guides/people.md).

Run locally from the repo root: `npm run dev -w people`, then open http://localhost:5174
(sign in there separately from the Hub on port 5173).
