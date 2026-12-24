# Using the Standards app

**Address:** https://haps-lab.github.io/haps-hub/standards/ (or the **Standards** tile on the Hub)

The lab's register of chemical standards: what is in each one, how it was made and which vials are left.

You need a Standards role to open it. **Viewers** see, search and export. **Contributors** also
add and edit; their changes are marked as pending until an editor approves them. **Editors** add
and edit without approval, and approve or deny (see [Review](hub.md#for-editors-review)).

## Finding a standard

Each card shows the code and name on the left, and the concentration and number of chemicals on the
right. The vial has the colour of the use: native, surrogate, injection or internal. A hollow vial is
empty. The colour never says how much is left; that is not recorded.

Type a code, a name, a chemical or a CAS number in **Search**, or click a use. The button at the end of
the search line shows only stock solutions or dilutions, or leaves out what is empty.

The arrow next to **Add** saves the standards on screen as a file for Excel, a line per chemical.

## A standard's page

**What is in it** groups the chemicals by concentration. Click a chemical to see every standard with
it. **How it was made** lists each volume. The arrow next to the code goes back to the list.

**Mark as empty** when a vial is used up. If there are several vials, press the one that is empty;
press it again to undo.

## Adding a standard

1. **Chemicals.** Open **Chemicals**, click **Add** and enter the ones that are missing. **Save and
   add another** is quickest for several. Labelled compounds are chemicals of their own.
2. **Stock solution.** In **Standards**, click **Add**, then **Stock solution**.
3. **Dilution.** On the page of the stock solution, click **Dilute**.

**Code.** Your initials and the next free number are filled in. Change them if somebody else made it or
the notebook says another number.

**Details** holds what is usually right already: made by you, today, one vial. Open it to change that, to
write notes, or to enter an older code that does not follow initials and number. If you divided one
preparation into several vials, say how many; they get the letters a, b... A new preparation, even
the same one, is a new standard with a new number.

**What goes in.**

- **Add chemicals** opens the list. Tick all that go in, enter what is the same for them (concentration
  in the bottle, volume added, vendor, solvent) and click **Add**. Correct single ones afterwards.
- **Vendor and code**, next to each chemical, is for what the label of the commercial solution says, for
  example Vendor X, code X-123. Standards can be found by it later.
- Chemicals used before start with the vendor, code and solvent of the last bottle, and its
  concentration if you leave that empty. Check them against the label.
- For a commercial mix, switch on **All in one bottle**: the volume is entered once.
- **Add a standard** puts in another standard of the register.
- Concentrations are in **pg/µL** and volumes in **µL**. 1 µg/mL is 1,000 pg/µL.

**Final volume.** Enter it and the solvent it was filled up with. The app says how much to add. For more
than one solvent, click **Another solvent** and enter its volume; the first one fills up the rest.

You never type a concentration of the standard itself: **Result** shows it while you type.

**Making it again.** Open the old standard and click **Make again**: the recipe is copied under a new number.

**An older standard** whose recipe you do not have at hand: click **Add**, then **Save only its code**.

## Correcting a standard

Click **Edit**. If other standards were made from it, their concentrations change too. The app shows
which ones, with the old and new values, before it saves. **History** keeps every version, and an
editor can bring one back.

## For the admin

- **Solvents and uses** are in **Lists** in the People app (`solvent` and `standard_role`).
- The red bin deletes a standard or chemical added by mistake. It is refused while a recipe uses it.
