# standards

The HAPs Hub Standards app, served at `https://haps-lab.github.io/haps-hub/standards/`.

- **Who uses it:** lab members, students and Standards viewers (see, search, export), contributors (add and edit, waiting for
  approval), editors (add, edit, approve and deny) and the Hub admin (also delete).
- **Screens:**
  - **Standards** (`#/`): cards with their concentration, search (code, name, chemical, CAS number),
    filters, export.
  - **Standard** (`#/standard/<id>`): what is in it and how it was made side by side, marking as empty,
    what was made from it, history. **Edit** (`#/standard/<id>/edit`).
  - **Add** (`#/new/mix`, `#/new/dilution`, `#/new/later` without a recipe, `#/new/dilution/<id>` of a
    standard, `#/new/copy/<id>` with the same recipe).
  - **Curves** (`#/curves`): cards with the concentration of each level, search, export.
  - **Curve** (`#/curve/<id>`): its vials, what went into each, one vial in detail, history.
    **Edit** (`#/curve/<id>/edit`).
  - **Add a curve** (`#/new-curve/existing` by hand, `#/new-curve/calculate` from the concentrations
    wanted, `#/new-curve/copy/<id>` of a curve).
  - **Chemicals** (`#/chemicals`) and one of them (`#/chemical/<id>`) with the standards it is in.
- **Tables it owns:** `standards`, `calibration_curves`, `chemicals` (history is in `audit_log` under app `standards`).
- **Tables it reads:** `people`, `vocab` (lists `standard_role`, `solvent`), `audit_log`.
- **Rules kept by the database** (not by these screens): the code is initials + number, or typed when
  there is no number; numbers and codes are unique; a recipe is complete, its volumes add up and no
  standard is made from itself; every level of a curve is complete; what a recipe or a curve uses cannot be deleted; contributors' changes are
  pending; only the admin deletes.

## How it works

- `src/recipe.ts`: the arithmetic. Concentrations and solvents are computed from the recipes, through
  any number of dilutions, and never stored. `src/logic.ts`: reading what people type, and turning
  the form into a recipe and back. Both without screens or database calls, with unit tests.
- `src/curve.ts`: reading a curve (a level is a recipe, so `recipe.ts` computes it).
  `src/curveForm.ts`: its form, and calculating the volumes of a new one. Same rules, with unit tests.
- `src/pages/StandardPicker.tsx`: the one list to choose standards from, made for hundreds of them.
- Searching is `find()` in `src/logic.ts`: answers with every word in one place win over loose ones.
- `src/hooks.ts`: loads the whole register and computes what is in every standard.
- The shape of a recipe is `Recipe` in `core/data/standards.ts`, which also splits it into lines for
  histories and the Review page.
- Units: volumes in µL, concentrations in pg/µL, always.
- New solvents and uses in the lists show up by themselves; colours of the uses are in `src/hooks.ts`.

Why it works like this: decisions [0016](../../docs/decisions/0016-standards-recipes-and-vials.md)
and [0017](../../docs/decisions/0017-calibration-curves.md) (curves).
Help for lab members: [docs/user-guides/standards.md](../../docs/user-guides/standards.md).

Run locally from the repo root: `npm run dev -w standards`, then open http://localhost:5177
(sign in there separately from the Hub on port 5173).
