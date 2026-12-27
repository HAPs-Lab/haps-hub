# Using the Sampling Sites app

**Address:** https://haps-lab.github.io/haps-hub/sites/ (or the **Sampling Sites** tile on the Hub)

Every sampling site of the networks and projects, with where it is and who looks after it.

Lab members and students can open it; others need a Sampling Sites role. **Viewers** see, search and export.
**Contributors** also add and edit; their changes are marked as pending until an editor
approves them. **Editors** add and edit without approval, and approve or deny (see
[Review](hub.md#for-editors-review)).

## Finding a site

Each project has its own tab. Type any part of a name, code or country in **Search**, or
click a type (**Background**, **Urban**...) or a region; click it again to see everything.

Only active sites show at first. The button at the end of the search line changes that.

**List** and **Map** show the same sites. On the map, drag to move, and scroll, pinch or use
**+** and **−** to zoom. Click a dot to see which site it is. Dots with only an outline are
sites that are not active.

The arrow next to **Add** saves the sites on screen as a file for Excel.

## A site's page

Codes, country, type, altitude, the local time there now, a small map, contacts and
**History**. **Street map** opens the place on OpenStreetMap, in a new tab. **Samples** opens the site in the Sample Bank.

## Adding or editing a site

Click **Add** in the project's tab, or **Edit** on the site's page.

- **Region and number** make the site code (`GAPS_AF04`). The next free number is filled in.
  Changing them later changes the code everywhere, so do that only to correct a mistake.
- **Latitude and longitude** are in decimal degrees; south and west are negative.
- **Time zone** comes from the coordinates. Choose another one if it is wrong.
- **Status**: set a site to **Inactive** when it stops. Do not delete it.
- **GMP code** and **GMP name** are the ones used in Global Monitoring Plan data.

## Contacts

Click **Add** under **Contacts** and type a name. Choose the person if they are found, or
**New person** to add them with their phone and email. New people are also added to the
People app.

The pencil opens a contact, to correct their name, organisation, phone or email. What contributors add or correct
waits for a People editor. The orange button next to it opens the person in People. When someone stops, enter the last day under **Until**: they
stay on the list as a past contact.

## Projects

**Projects** lists the networks and projects. Click one to change it, or **Add** for a new
one. The code starts every site code, so it cannot change once there are sites.

## For the admin

### Regions and types of a new project

A new project has no regions, so its sites use codes you type. To give it the same regions
and types as GAPS, open the project before adding sites and click **Use the regions and
types of GAPS**. Change the lists under **Lists** in the People app.

### Importing sites from Excel

1. Click **Import** and choose the file (.xlsx). It is read on your computer; nothing is saved yet.
2. Look at **Columns** if something is missing: it shows which column is used for what.
3. Look through the rows. **To check** are fine to add, but look at the note, for example
   about the time zone. **Problems** are left out. **Already here** are skipped: an import
   never changes a site that is in the Hub.
4. Click a row to see everything that would be saved.
5. Click **Add** and confirm. Either all the sites are added or, if something goes wrong, none.

To correct problems, change the file, save it and choose it again.

### Deleting a site

The red bin on a site's page is for sites added by mistake. Its contacts are removed with it;
the people stay in the People app.
