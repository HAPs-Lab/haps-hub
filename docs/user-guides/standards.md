# Using the Standards app

**Address:** https://haps-lab.github.io/haps-hub/standards/ (or the **Standards** tile on the Hub)

The lab's register of chemical standards: what is in each one, how it was made and which vials are left.

Lab members and students can open it; others need a Standards role. **Viewers** see, search and export. **Contributors** also
add and edit; their changes are marked as pending until an editor approves them. **Editors** add
and edit without approval, and approve or deny (see [Review](hub.md#for-editors-review)).

## Finding a standard

Each card shows the code and name on the left, and the concentration and number of chemicals on the
right. The vial has the colour of the use: native, surrogate, injection or internal. A hollow vial is
empty. The colour never says how much is left; that is not recorded.

Small vials with letters mean that there are several of the same: a, b, c... Hollow ones are empty.

Type a code, a name, a chemical or a CAS number in **Search**, or click a use. When a chemical was found,
the card shows it with its concentration. Enter opens the first result. The button at the end of
the search line shows only stock solutions or dilutions, or leaves out what is empty.

The arrow next to **Add** saves the standards on screen as a file for Excel, a line per chemical.

## A standard's page

**What is in it** groups the chemicals by concentration. Click a chemical to see every standard with
it. **How it was made** lists each volume. The arrow next to the code goes back to the list.

**Mark as empty** when a vial is used up. If there are several vials, press the one that is empty;
press it again to undo.

## Adding a standard

1. **Chemicals.** Open **Chemicals**, click **Add** and enter the ones that are missing, a line each;
   Enter goes to the next line. The app says when one is in the list already, also under another name.
   Labelled compounds are chemicals of their own.
2. **Stock solution.** In **Standards**, click **Add**, then **Stock solution**.
3. **Dilution.** On the page of the stock solution, click **Dilute**.

**Code.** Your initials and the next free number are filled in. Change them if somebody else made it or
the notebook says another number: with the initials of somebody in People, that person is set as the maker.
For an older one, correct **Made on** too, or clear it if the day is not known.

**Details** holds what is usually right already: made by you, one vial. Open it to change that, to
write notes, or to enter an older code that does not follow initials and number. If you divided one
preparation into several vials, say how many; they get the letters a, b... A new preparation, even
the same one, is a new standard with a new number.

**What goes in.**

- **Add chemicals** opens the list. Tick all that go in, enter what is the same for them (concentration
  in the bottle, volume added, vendor, solvent) and click **Add**. Correct single ones afterwards.
- **Standard code** and **Vendor**, next to each chemical, are for what the label of the commercial solution
  says, for example code X-123 of Vendor X. Standards can be found by them later.
- Chemicals used before start with the vendor, code and solvent of the last bottle, and its
  concentration if you leave that empty. Check them against the label.
- For a commercial mix, switch on **All in one bottle**: the volume is entered once.
- **Add a standard** puts in another standard of the register. The list shows the newest first; type a code,
  name or chemical to find the others. With several vials, press the letter of the one you used. What is used
  up shows only when you search.
- Concentrations are in **pg/µL** and volumes in **µL**. 1 µg/mL is 1,000 pg/µL.

**Final volume.** Enter it and the solvent it was filled up with. The app says how much to add. For more
than one solvent, click **Another solvent** and enter its volume; the first one fills up the rest.

**A dilution** is quickest with the buttons **1:2** to **1:100**: they work out the volumes.

You never type a concentration of the standard itself: **Result** shows it while you type.

If you leave a form with something unsaved in it, the app asks first.

**Making it again.** Open the old standard and click **Make again**: the recipe is copied under a new number.

**An older standard** whose recipe you do not have at hand: click **Add**, then **Save only its code**.

## Calibration curves

The **Curves** tab lists them, newest first, with the concentration of each level. On the page of a
curve, the vials are in a row and the strips below show the µL of everything that went in. Press a vial
to see all that is in it.

Click **Add** and choose one:

- **Add existing curve**, to record what went into each vial. Click **Add standards** and tick the ones
  you used: a dilution and its stock solution are two of them. Then type the µL in the box of each vial,
  and leave a box empty if it did not go in. Do the same with **Add a solvent**.
- **Calculate new curve**, to let the app suggest the volumes. Type the concentrations you want, choose
  the native, surrogate and injection standards, and click **Calculate**. Dilutions of a native standard
  are found by themselves. Check the suggestion, change what you like, and save it.

Good to know:

- Type a space or press Enter to go to the next box. A space after the last one adds a level.
- **Same in every level** and **Fill up to** save typing. They appear when they can be used.
- **Total** and **Native** at the bottom are computed while you type. Every vial has to add up to its
  volume before you can save.
- If a kind of standard is missing for a calculation, the app says which one.
- **Make again** copies a curve with today's date. Standards that are used up are marked **Empty**:
  click their code to choose another one; the volumes stay.

## Correcting a standard

Click **Edit**. If other standards or curves were made from it, their concentrations change too. The app shows
which ones, with the old and new values, before it saves. **History** keeps every version, and an
editor can bring one back.

## For the admin

- **Solvents and uses** are in **Lists** in the People app (`solvent` and `standard_role`).
- The red bin deletes a standard or chemical added by mistake. It is refused while a recipe or a curve uses it. It also deletes curves.
