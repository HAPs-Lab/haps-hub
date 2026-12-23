# 0015. The calendar: one page, edited in place

- **Date:** 2026-12-23
- **Status:** Accepted

## Context

The GAPS Calendar replaces a spreadsheet. It is a manual tracker: easy to look at, easy to
change, a record of past years and a help to plan the next ones.

## Decision

- **Everything is on one page:** every year, a row per network, four quarters across, and one
  comment per row. No pages inside it, and no years to open or close. A small box opens at the
  quarter being changed, also for approval and history. Only the admin's import has its own page.
- **It looks like an app, not a table:** a card per year, soft tiles instead of grid lines, a quiet
  colour per network. Comments take one line whatever their length; the rest shows in a bubble.
- **Newest years come first**, and can be turned around. Years show up to the last one with something
  in it. A button adds blank ones, which are not stored: they last until the page is reloaded or left.
- **One record per sampler and starting quarter**, with the last quarter it covers. A whole-year
  sample is one record and one long bar. A PUF for metals is its own sampler, `PUFmetal`.
- **Approval only for years that are over.** Plans change often and are not a record of anything
  yet, so contributors change the current and later years freely. The database decides, by the
  year of the record; the year of a record can never change.
- **Taking a sampler off is an edit, not a deletion**, so it can wait for approval and be undone.
- **No link to the Sample Bank.** The calendar says what was meant to happen, by hand.

## Consequences

- Other apps' tables keep the rule of [0013](0013-contributors-and-approval.md): every change by a
  contributor is pending. An exception is added in `private.needs_approval()`, with tests.
- On 1 January the year that just ended starts to need approval.
- The same sampler cannot start twice in the same quarter of one network and year.
