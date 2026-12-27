# 0020. Who sees what: the lab sees every app, private details stay private

- **Date:** 2026-12-27
- **Status:** Accepted. Adds to [0013](0013-contributors-and-approval.md); approval works as before.

## Context

Every new student needed a role in each app before seeing anything. At the same time the database was looser
than the screens: a role in any app was enough to read every app's data, and the phone, email and notes of
everyone, also in the history.

## Decision

| | Visitor, partner, site contact | Lab member, student | People editor | Admin |
| --- | --- | --- | --- | --- |
| Apps | Those they have a role in | See all; roles add more | By kind and roles | Everything |
| Names, organisation, kind | See, with any role | See | Edit | Edit |
| Phone and email of current site contacts | See, with a Sites or Sample Bank role | See | Edit | Edit |
| Phone and email of others, notes, who has a login | Hidden | Hidden | See, edit | See, edit |
| History of people, everyone's roles | Hidden | Hidden | See | See |
| Roles, logins, lists, deleting, handing over | No | No | No | Yes |

- **The kind of person opens the apps.** Lab members and students with a login are viewers everywhere without a
  role. Roles are for adding, editing and approving, and for outsiders. A new login that matches nobody in
  People starts as a visitor.
- **Whatever decides who gets in is the admin's:** roles, logins, and the kind and Active switch of anyone with a login.
- **People has viewers and editors only.** People are few and change seldom. Everyone corrects their own phone,
  contact email and organisation in My account, without approval.
- **Sites editors add and correct site contacts without approval;** Sites contributors with approval.
- **Each app's data needs access to that app.** Shared by all members: names, projects, lists, who the admin is.
- **Links to other apps are small buttons** in that app's colour, shown only to people who can open it. Names in
  histories stay plain text: there are many, and a tap would leave the page by mistake.

## How

- Sensitive columns stay in `people`, but the API may not read them (column grants).
  `people_details()` gives them per person asking. A table of their own would split each edit into two
  history entries and two approvals.
- `select('*')` on `people` is refused, so apps ask for `PERSON_COLUMNS`.
- A colleague named as site contact by a contributor shows their phone only after approval. Otherwise naming
  someone would be a way to read it.

## Consequences

- The change came in two migrations with app releases in between, because migrations go live before apps.
- A new app gets its viewers for free. Its policies use `has_app_role('<app>')`, not `is_member()`; an app that
  shows another app's data needs that app's policy to allow it.
