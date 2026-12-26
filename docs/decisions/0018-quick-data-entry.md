# 0018. Data entry in Standards: what the first real records taught

- **Date:** 2026-12-25
- **Status:** Accepted

## Context

The first 22 chemicals, 10 standards and 2 curves were typed in through the app. That showed where time and
attention went: chemicals one by one, a fold to open for every bottle's code, the maker and the date hidden
although wrong for every older standard, and three lines in the pickers for one standard with three vials.

## Decision

- **Many of the same are entered as lines:** new chemicals are added a line each and saved together.
- **What changes from line to line is in sight, what stays the same is folded:** the code of each bottle is a
  column; its vendor and solvent, usually shared, stay behind a click.
- **One entry sets what follows from it:** initials set the maker, a stock sets the use and solvent of its
  dilution, a factor (1:10) sets the volumes, the last curve sets the solvent of a calculated one. All of
  it stays visible and can be changed.
- **The app warns about likely mistakes instead of blocking them:** a chemical that exists under another name,
  today's date on an old number.
- **One standard is one line everywhere;** letters choose among its vials.
- **Search prefers answers with every word in one place,** and says which chemical was found.
- **Leaving a form with unsaved work asks first** (`useLeaveGuard` in `core/ui`, for every app).

## Consequences

- Molecular weight and notes of a chemical are added on its page, not when it is created.
- Entering from a spreadsheet stays out: records are built by hand in the app.
- The forms of the other apps can use `useLeaveGuard` when they are next changed.
