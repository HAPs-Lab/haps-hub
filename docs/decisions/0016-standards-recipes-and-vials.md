# 0016. Standards: one recipe per preparation, concentrations computed

- **Date:** 2026-12-24
- **Status:** Accepted

## Context

The lab's standards were recorded in a paper notebook. The Extraction Tracker will need to say
exactly which vial was added to each sample, and what was in it.

## Decision

- **One record per preparation.** A new preparation always gets a new number, even when it is
  identical to an older one. Letters (a, b, c...) only mean that one preparation was divided into
  several vials, so the record says how many there are and the recipe is typed once.
  Other apps point to a standard and the position of the vial.
- **Vials can be marked as empty.** What is left in the others is not recorded, nor are expiry
  dates or storage places. Drawings of vials never show a level, which would suggest otherwise:
  they have the colour of the standard's use, or are hollow. Nearly every standard has one vial, so
  the screens are made for one; more appear only when there are more.
- **The way of working is chemicals, then stock solutions, then dilutions** (then calibration curves).
  Recipes pick from the list of chemicals, several at once, and start from the details of the
  last bottle of the same chemical. Anything that is not a dilution is called a stock solution.
- **Made to be read at a glance:** chemicals are grouped under the concentration they share, and
  bottles that went in the same way share a line. Vendors, codes and history open on demand.
- **Concentrations are never typed or stored.** They are computed from the recipes every time, so
  correcting a standard corrects everything made from it. The app says which standards will
  change, and how, before saving. The history keeps the old recipe.
- **A recipe is one value in the record** (`standards.recipe`, JSON), not rows in other tables. It is
  saved, approved, denied and restored as a whole: a mix of twenty chemicals is one change to
  review, and can never be half approved. The database checks it as foreign keys and constraints
  would: chemicals, standards, vials and solvents exist, the volumes add up, no standard is made
  from itself, and nothing used in a recipe can be deleted.
- **What goes in has one volume and one or more chemicals**, because commercial mixes hold many.
  One solvent fills up to the final volume; others can be added with their own volume.
- **Units are fixed:** µL and pg/µL, in column names and on the screens. Volumes are taken as additive.
- **Codes** are initials and a lab-wide number, built by the database. Codes that do not follow the
  pattern (older or outside standards) are typed. A standard can be saved without its recipe.
- **No import:** standards are typed in as they are needed.
- **Approval** follows the usual rule ([0013](0013-contributors-and-approval.md)).
- **`chemicals` is a general list**, shared with later apps.

## Consequences

- Asking the database directly for "every standard with chemical X" means looking inside the
  recipes; the apps load the whole register, which stays small (a few hundred records).
- The arithmetic lives in one place, `apps/standards/src/recipe.ts`. When another app needs
  concentrations, move it to `core`.
- Calibration curves are built on standards in the same way ([0017](0017-calibration-curves.md)).
