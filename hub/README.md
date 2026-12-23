# hub

The HAPs Hub landing page, served at `https://haps-lab.github.io/haps-hub/`.

- **Who uses it:** everyone with a login. Visitors without one see only the sign-in screen (and, later, the public Air Volume Calculator link).
- **Screens:** sign-in; app tiles shown by the person's roles (apps not built yet show "Coming soon"); My account (roles, change password); Review (editors and the admin: approve or deny what contributors added or changed, many at once).
- **Tables it reads:** `apps`, `audit_log`, and the `my_access()` function (person, admin flag, roles).
- **Tables it owns:** `apps` (edited by the admin).

Run locally from the repo root: `npm run dev`, then open http://localhost:5173.
