# 0014. Sampling sites: codes, map and import

- **Date:** 2026-12-23
- **Status:** Accepted

## Decision

- **The database builds the site code** from the project, region and number (`GAPS_AF04`), so a
  code never disagrees with its parts. Projects without regions type their own short code.
  A project's code is fixed once it has sites.
- **Contacts have one kind**, "Site contact", with optional first and last days. There is no
  separate role at the site. People who may add sites may also add a site contact to People;
  it waits for approval like any other contribution.
- **The map is an outline drawn from files of this site.** No outside map service is contacted,
  so nobody else learns which places people look at, and nothing is added to the content
  security policy. A link on each site opens a street map in a new tab, only when clicked.
- **Time zones come from the coordinates**, checked against the site's country, and can be changed.
- **One import page for every app** (`core/import`), for the admin only: choose an Excel file, see
  every row with its problems, confirm. It only adds: records already in the Hub are skipped,
  never changed, and rows with problems are left out. All rows are saved together or none is.
  The file is read on the person's own device and is not stored anywhere.

## Consequences

- Later apps with an import (the Calendar) describe their columns and checks, and reuse the page.
- The outlines show borders as Natural Earth draws them; they are for orientation only.
- Changing many existing sites at once is not possible from a file; edit them in the app.
