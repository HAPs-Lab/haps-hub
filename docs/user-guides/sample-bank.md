# Using the Sample Bank app

**Address:** https://haps-lab.github.io/haps-hub/sample-bank/ (or the **Sample Bank** tile on the Hub)

Every sample and blank of the networks: what was sent, what came back, in which freezer it is and what
happened to it. The app starts with the 2026 samples; older ones come later.

Lab members and students can open it; others need a Sample Bank role. **Viewers** see, search and export. **Contributors** and
**editors** also work with the samples; see [Approval](#approval).

## The three views

- **Shipments:** every site of a year with its samples as circles. For kits and parcels.
- **Samples:** all samples of all years. For finding some, and for working with many at once.
- **Table:** one year as a bar per sample. For checking and completing dates.

The colour and the icon of a circle say where the sample is: to send, at the site, in the lab, extracted,
shipped out, archived or not received. **FB** is a field blank, **LB** a lab blank. A small number means
that several samples share the place, a letter that there is more than one of the same.

Click a circle anywhere for its details, everything that happened to it, and its changes.

## A parcel arrives

1. In **Shipments**, type the site code, name or contact in **Parcel arrived?** and press Enter.
2. Check the day, and choose the freezer the samples go in.
3. The page lists what is still expected from the year you were looking at. If the parcel has samples of
   another year, press **... expected from 2025**. For each expected sample press **Received** or **Not received**. Leave the ones that will come
   later as they are. **All received** answers for all.
4. **Received:** pick the days of deployment and retrieval as written on the label, with the hour if there
   is one (local time). If the sample before was retrieved the same day, one click fills it in.
   Another freezer or a comment can be given for each sample.
5. **Not received:** press the reason and write what you know.
6. Press **Save**. The next parcel can be typed right away.

**Something is in the parcel that is not listed?** Press **Another sample in the parcel**, say what it is,
and **Add to this parcel**. If that sample exists already, the new one gets the next letter (B, C...).

**A sample turns up after it was marked as not received:** open its site and press **It came after all**.

The app points out likely mistakes, like dates that belong to another quarter. It never stops you from saving.

## Something happens to many samples

Moving, extracting, taking a portion, shipping, archiving and sending kits work the same everywhere:

1. Choose the samples.
   - In **Samples**, type a code (`AF05 Q2 2026`) and press Enter; then the next one. Or tick them.
     Hold Shift to tick everything in between.
   - In the **Table**, tick them.
   - In **Shipments**, press **Choose several**, then circles or whole sites. Press a number at the top
     first to choose everything of one kind, for example all that is still to be sent.
2. In the bar at the bottom, press what happened, complete it, and **Save**.

Samples it does not fit are left out, and the bar says which. Each sample keeps its place in the freezer until it is
moved, shipped or extracted.

**Undo** shows for a few seconds after everything you save.

## The table

Everything is changed in place. Click a date for the calendar, the freezer for another one, the status to
say what happened, and the comment to read or write it. **Y** says that a sample arrived today; correct the
day if it was another one. **N** asks why it did not. Pressed the wrong one? Press the other letter: N replaces
an arrival, and Y brings it back as it was. Pressing the same letter again offers to take the answer back. Once a
sample was extracted, shipped or archived, take that back first, in its details. The icons at the end show the site's contact, where
the site is, and the details of the sample.

Yellow places are missing. **To check** shows only samples with something missing or odd, or waiting for an editor. Click a
heading to sort. The arrow at the top saves the table as a file for Excel.

## Adding samples

**Add samples** adds a whole year, or a single one:

1. Choose the network, sampler, year and quarters, and when field blanks are taken.
2. Tick the sites. A new year starts with all active sites; **As in 2026** ticks the sites of the year before.
3. **Sites with more than one:** say how many samples or field blanks they get. They get the letters A, B...
4. The line at the bottom says how many are new. Samples that exist stay as they are.

A field blank belongs to the quarter it was taken in. If that is not known, use the first quarter sampled.

**Codes** are made by the app, never typed: `GAPS_AF05_Q2_2026_PUF`, `GAPS_FB_AF05_Q2_2026_PUF`. When a second
sample gets the letter B, the first one keeps its code without a letter. Its details then offer **Add the A**.
**Correct the code** is there too, for a sample entered under the wrong quarter, year, sampler or kind.

**Lab blanks** come from the [Extraction Tracker](extraction.md). Starting a batch there also marks its samples as
**Extracted**; to change that, take the sample out of the batch. Whenever it is needed, samples can still be marked as
**Extracted** by hand.

## Correcting something

In the details of a sample, under **So far**, the pencil next to each line corrects its day, freezer or
person. **Take it back** is for something recorded by mistake.

## Approval

Routine work never waits: parcels, everything that happens to samples, filling in what was blank, comments,
and correcting what you typed yourself in the last 24 hours.

For contributors, two things wait for an editor: **new samples**, and **changes to something that somebody
recorded before**. They show at once, with a small clock. Editors approve or deny in the details of the
sample, or many at once on the [Review page](hub.md#for-editors-review).

## For the admin

- **Freezers** and the **reasons** for not receiving a sample are in **Lists** in the People app
  (`storage_place` and `not_received_reason`). The code is what the table shows, for example `22`.
- The red bin at the end of a sample's details deletes one that was added by mistake.
- The code of a site cannot change any more once it has samples, because it is part of their codes.
