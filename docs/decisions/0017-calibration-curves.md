# 0017. Calibration curves: a record first, a calculator second

- **Date:** 2026-12-24
- **Status:** Accepted

## Context

A calibration curve is a row of vials (levels A, B, C...) of the same final volume. Each holds native
standards at its own concentration, the same surrogate and injection standards, and solvents. Low levels
use a dilution and high levels its stock solution. What matters most is a true record of what went
into each vial.

## Decision

- **Adding a curve starts with a choice:** *Add existing curve* records by hand what went into each vial;
  *Calculate new curve* suggests it. Calculating only fills in the same form, where everything can be
  changed before saving. One form to learn, and nothing is ever chosen silently.
- **The form is a line per vial of a standard and per solvent, with a box per level.** An empty box means
  that it was not added. A dilution and its stock are separate lines; the page of the curve shows them as
  one strip, because they are the same mix.
- **A curve is one value in the record** (`calibration_curves.levels`, JSON), as recipes are
  ([0016](0016-standards-recipes-and-vials.md)): saved, approved, denied and restored as a whole. Every
  level is checked like a recipe, but can hold only standards of the register and solvents.
- **Only volumes are stored.** Concentrations are computed from the volumes and the standards each time,
  so a corrected standard corrects its curves, after a warning that lists them.
- **Name and day, no code.** The same name can be used again on another day.
- **Standards and vials used in a curve cannot be deleted.**
- **How volumes are calculated:** the weakest dilution is used until it would take more than 20% of the
  vial, then the next stronger one. When one native changes, all do, so that people change bottles
  between the same two vials. Of several dilutions of the same strength, the newest with something
  left is taken. The app says when a kind of standard is missing, a level does not fit, or a volume is
  under 1 µL.
- **Made for hundreds of standards:** they are chosen in one searchable list, newest first. Empty
  vials appear only when somebody searches for them, and long lists show their first few.

## Consequences

- The wanted concentrations are not kept: after saving, a calculated curve is like any other.
- A mix whose chemicals have different concentrations is called after the one most of them share.
- Whether a curve is used up is not recorded; the newest are listed first.
