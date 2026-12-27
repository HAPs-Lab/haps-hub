# Using the GAPS Calendar app

**Address:** https://haps-lab.github.io/haps-hub/calendar/ (or the **GAPS Calendar** tile on the Hub)

What each network deploys in every quarter: past years, this year and plans. It is filled in by
hand and is not connected to the Sample Bank.

Lab members and students can open it; others need a GAPS Calendar role. **Viewers** see and export. **Contributors** and
**editors** also change it; see [Approval](#approval).

## Reading it

Every year is a card with a line for GAPS and, from 2018, one for GAPS-MC. This year is highlighted.
Colours are samplers: yellow PUF, green PUFmetal (PUF for metals), blue SIP. Orange with a box
is PUF kept in the **archive** for later.

- **Solid:** executed. **Dashed:** planned. **Crossed out:** cancelled.
- **A long bar** is one sample over several quarters, for example the whole year.
- **A small clock** means that a change waits for approval.

**Newest first / Oldest first** turns the years around; your device remembers it. The arrow next
to it saves the calendar as a file for Excel.

## Changing it

Click a quarter. In the small box that opens:

- **+ PUF**, **+ SIP**, **+ PUFmetal** add a sampler. It starts as planned, or as executed if the
  quarter is over.
- **Planned, Executed, Cancelled** set the status. Use **Cancelled** for something that was
  planned but did not happen, so that it stays visible.
- **Q1**, **Q1 to Q2**... **Whole year** set the quarters one sample covers. Start in the quarter
  of deployment.
- **Archive** marks samples kept in the freezers.
- The red **minus** takes the sampler off, for mistakes.
- **History** shows every change.

Everything is saved at once. Close the box with **Esc**, or click somewhere else.

**Comments:** click the end of the line (on a phone, next to the network's name), type and press
**Enter**. Closing the box any other way saves too, except **Esc**, which leaves the comment as it
was. A long comment is cut off with "...": point at it or click it to read all of it.

**Planning ahead:** the calendar shows the years up to the last one with something in it. **Add** and
the next year, above the newest year, brings a blank one to fill in. A blank year has a bin under
its number to take it away again; it also goes when you reload or leave the page. As soon as
something is in it, it stays.

## Approval

Anyone who can edit may change **this year and later years** freely.

In **years that are over**, a contributor's change shows at once but waits for an editor.
Editors click **waiting** at the top to go from one to the next, and **Approve** or **Deny** in
the box. The [Review page](hub.md#for-editors-review) of the Hub handles many at once.

## For the admin: importing from Excel

1. Click **Import** and choose the file (.xlsx). It is read on your computer; nothing is saved yet.
2. Each line of the preview is one network in one year. Click it to see what would be saved.
3. Click **Add** and confirm. Either everything is added or, if something goes wrong, nothing.

The file needs the columns Year, Sites (or Network), Q1, Q2, Q3 and Q4; Comments is optional.
A quarter says for example `PUF archive`, `PUF metals (integrated)` or `PUF, SIP`. A year can take
several rows, with the year only in the first. `Core` means GAPS and `MC` means GAPS-MC. Past
quarters are added as executed and later ones as planned, unless the cell says otherwise.

An import only adds. What is already in the calendar is skipped, also if it was changed or taken
off. Colours in the file are ignored.
