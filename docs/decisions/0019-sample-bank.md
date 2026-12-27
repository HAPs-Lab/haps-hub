# 0019. Sample Bank: events, parcels, and what needs approval

- **Date:** 2026-12-27
- **Status:** Accepted

## Context

The lab tracked its samples in a workbook with a sheet per year and sampler. All samples of a year are
listed ahead; then parcels arrive site by site, and students and operators copy what the labels say.
Later, many samples are moved, extracted or shipped at once. Free text carried the status.

## Decision

- **What happened to a sample is a list of events** (`sample_events`): sent, received, not received,
  moved, portion taken, extracted, shipped, archived. Status, freezer and arrival are worked out from them in a
  view (`sample_status`) and stored nowhere, so they cannot drift.
- **The last event recorded decides, not the latest date.** Dates are typed from labels and
  memory, also for things that happened long ago; the order in which people record them is reliable.
- **A sample leaves its freezer when it is extracted, shipped or not received.** Moving and taking a portion do
  not change the status.
- **Deployment and retrieval are dates of the sample,** because that is what a label says. They are local to
  the site. Likely mistakes are pointed out, never refused.
- **No letter and the letter A are the same place.** The first sample never changes its code by itself when a
  second one gets the B; people can add the A.
- **Routine work needs no approval.** For contributors only two things wait: new samples, and changes to a value
  that somebody recorded. Correcting one's own entries is free for 24 hours. An exception to
  [0013](0013-contributors-and-approval.md), in `private.needs_approval()`.
- **Everything can be undone right after.** Events are taken back (`removed`), values put back, and samples that
  were just added are removed. That is the one case in which someone other than the admin deletes: their own new
  samples, for a day, while nobody else has worked with them.
- **Y and N correct each other** (`change_answer`). An arrival turned into "not received" is taken back, because it
  never happened. A "not received" stays in the history when the sample arrives after all, unless the same
  person just recorded it by mistake.
- **A parcel is about one year.** The page of a site expects the samples of the year on screen, and offers the ones
  missing from other years with a click. Listing all years at once made arrived samples look expected.
- **A parcel is saved in one go** (`save_parcel`), and refused if somebody else recorded one of its samples
  meanwhile.
- **Three views of the same samples,** one for each kind of work: Shipments (sites and parcels), Samples (search, many at
  once) and Table (a year, bar by bar, for those used to the workbook). The same bar records what happened in all three.
- **Site cards have one size:** the same places for every site, whatever it has. Samples share a circle when
  there are several.
- **Days are picked in a calendar** (`DateField` in `core/ui`), for later apps too.
- **Lab blanks belong to an extraction.** The database knows them (code, day), but they are entered in the Extraction
  Tracker, not here. "Extracted" can always be set by hand as well.

## Consequences

- The code of a site cannot change once it has samples: jars are labelled with it.
- The Extraction Tracker will add `extracted` events, and link them to its batches with a new column.
- The Samples view loads every sample. That is quick for some thousands; when the older years come in, searching
  should move to the database.
- Older samples are not here yet. They get their own plan first.
