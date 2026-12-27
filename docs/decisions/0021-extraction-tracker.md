# 0021. Extraction Tracker: a batch sheet that works without a connection

- **Date:** 2026-12-27
- **Status:** Accepted

## Context

Extractions run over several days at the bench, with a paper sheet: samples down the side, standards and steps across, a tick
in each box. The Wi-Fi there is poor, people wear gloves, and two people often share a batch. Procedures vary and change.

## Decision

**The sheet**

- **A procedure is a list of steps** by day, each of one kind: a step, a standard or an ASE run. It says which steps the
  operator confirms; the others are instructions. The method belongs to the ASE step, because some procedures run two.
- **A batch keeps its own copy of the steps.** Procedures can be edited freely, without versions, and old batches still
  show what was done.
- **One row per box** (`batch_entries`): a step of a sample, with result, volume, vial, method, comment, person and day. A
  whole step that was not used is one row without a sample. Boxes are emptied, never deleted.
- **One network, sampler and year per batch,** because its code has one of each. A second batch on the same day gets the
  letter B.
- **Lab blanks are made here** and always have a letter. They are numbered first, as on the paper sheet; samples added later get
  the next numbers, so that what is written on glassware stays right.
- **A sample in a batch is extracted.** `sample_events.batch_id` links the event to the batch. As long as the sample is in the
  batch, that event cannot be taken back in the Sample Bank; taking it out of the batch does so.

**Without a connection**

- **Every entry takes the same way,** with or without a connection: kept on the device first (IndexedDB), then sent. There is no
  separate offline mode that would only be tried when it is needed.
- **`save_entries()` can get the same entry twice.** An entry says what the box should be and what it was on the screen. If it is
  so already, nothing happens; a lost answer is therefore harmless.
- **A clash is only a clash** when somebody else entered something different in the same box since. Then nothing is overwritten
  and the person decides. The value that was not chosen stays on record.
- **Only boxes work offline.** Starting, finishing and changing samples touch the Sample Bank and the codes, which must be right at
  once.
- **Each window sends its own entries,** and takes over those of windows that were closed (Web Locks).
- **On the device:** open batches, procedures, codes and names of standards, names of people. No emails or phones. Signing out
  removes the copies; entries that are not sent stay, for that person only.
- **The app's own files** are kept by a small service worker (`core/vite/offline.ts`), written at build time. The page itself
  comes from the network first, so that a new release shows at once. Other apps can use it with `offline` in their
  `vite.config.ts`.
- **An old sign-in still opens the app offline,** with the roles known the last time (`core/auth/remembered.ts`). This decides only
  what shows; the database checks everything when the entries arrive.

**Approval**

- Routine work never waits, as in the Sample Bank ([0019](0019-sample-bank.md)). For contributors, procedures, changes to a finished batch
  and changes to what someone else recorded do. The rules are in `private.needs_approval()`.

## Consequences

- People with a role only in this app can read samples, their events, sites and standards, which batches point to.
- Contributors here can mark samples as extracted and make lab blanks without a Sample Bank role, but only through a batch.
- iPhones delete what websites keep after a week without a visit, unless the app is on the home screen. The guide says so.
- Not here yet: QA/QC spikes as a kind of sample, and where the finished vials are stored.
