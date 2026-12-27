# Using the Extraction Tracker

**Address:** https://haps-lab.github.io/haps-hub/extraction/ (or the **Extraction Tracker** tile on the Hub)

The batch sheet of an extraction, at the bench: which samples are extracted together, which standards went in, and which
steps are done. It works on a phone, and goes on working when the Wi-Fi does not.

Lab members and students can open it; others need an Extraction Tracker role. **Contributors** and **editors** also start
batches and tick steps; see [Approval](#approval).

## On your phone, once

1. Open the address above and sign in.
2. Put it on the home screen. **iPhone:** in Safari, Share, then **Add to Home Screen**. **Android:** in Chrome, the menu,
   then **Add to Home screen** or **Install**.
3. Open it from there while you have a connection, and sign in if it asks. From then on it also opens without one.

On an iPhone the home screen matters: Safari may delete what a website keeps when you do not open it for a week. Use a
screen lock too, because what waits on the phone is not encrypted.

## Starting a batch

1. **Batches**, then **New batch**. Choose the network, the year of the samples and the sampler.
2. Choose the **procedure** from the list, and the day the **extraction starts**.
3. Press the samples. The card **In this batch** shows everything you chose; press one there to take it out.
4. Press **Lab blank** once for each lab blank. They are called `LB_20261227_A`, `_B` and so on, after the first day.
5. Press **Start**. The samples are now **Extracted** in the Sample Bank.

A batch has one network, one year and one sampler. Only samples in the lab are listed; **Not in the lab** shows the others,
for example when their arrival was not entered yet. The app numbers the samples, lab blanks first: write that number on
cells, bottles and tubes. It never changes.

## Ticking steps

The batch is one page with a section per day. Each step is one line.

- **The round tick** says that the step is done for every sample that is still empty.
- **Press the step** to open it and tick sample by sample. Press a tick of today again to take it back.
- **Pink lines are standards.** Take the vial used last or another one, check the volume, then tick. Vial and volume go
  with every sample you tick from then on.
- **Something else:** press it and then a sample, for a different volume or vial, a problem, a step that was not done, or a
  comment.
- **Not used** crosses a whole step out.
- Lines with a book are instructions to read. They have no tick.

The button with your initials says whose name and which day go with your ticks. Change it on a shared tablet, or when you
copy from paper. It goes back to you and today by itself the next day.

**Sheet** shows the whole batch at once: steps down the page, samples across. What differs from the rest is amber, with the
reason under the step. Press any box for its details.

## Without a connection

Go on ticking. The cloud at the top shows how much waits on the device, and everything is sent by itself when the
connection is back, also if you closed the app meanwhile. Press the cloud to see the list.

Inside an open batch everything works. These need a connection: starting a batch, changing its samples or its steps, finishing
it, and changing procedures.

**Two people in the same batch:** different boxes simply combine. If somebody else entered something different in the same box,
the app shows both and asks which is right. Both stay in the history.

**Signing out** with something still waiting: the app warns you. The entries stay on that device and are sent when you sign
in there again. Nobody else who signs in there sees them.

## Finishing

Press **Finish batch**. The app lists what is still empty, asks for the last day, and completes the code of the batch
(`GAPS_PUF_2026_20261227-20261229`). Finished batches are at the bottom of **Batches**, with a search.

## Correcting something

- **Undo** shows for a few seconds after everything you do.
- The **i** at the top of a batch has its first and last day, its samples, a comment, and **Open again** for a finished one.
- Changing the first day also changes the names of the lab blanks and the day in the Sample Bank.
- A sample taken out of a batch goes back to its freezer in the Sample Bank, and its ticks are lost.
- A batch started by mistake can be **deleted** the same day by whoever started it, as long as nobody else has filled anything
  in. Later, an editor can.

## Procedures

**Procedures** lists the ways of extracting. Press one to see and change its steps:

- Press a step to change its name, instructions, day, volume or method.
- The tick at its end says whether the operator confirms it. Standards are always confirmed.
- **Order** shows arrows to move steps; past the end of a day they go to the next one.
- The two squares at the top make a copy, for a variant. **No longer used** keeps it on old batches but out of the list.

Changes count for new batches. Batches that have started keep the steps they started with. A step that only one batch needs is
added in that batch, with **Step**.

**Editors** can also add several procedures at once **From a file** (JSON). It shows them first and only adds.

## Approval

Routine work never waits: starting and finishing batches, ticks, volumes, vials, comments, and correcting your own entries of
the last 24 hours.

For contributors, these wait for an editor: new and changed **procedures**, changes to a **finished batch**, and changes to
**what somebody else recorded**. They show at once, with a small mark. Editors approve or deny on the spot, or many at once on
the [Review page](hub.md#for-editors-review).
