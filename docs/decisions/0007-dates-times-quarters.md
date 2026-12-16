# 0007. Dates, times, quarters and network years

Status: accepted (December 2026)

- Dates are stored as real dates, never text. An unknown date is left empty with a note.
- Deployment and retrieval are a date, a local time and the site's time zone (from the
  site record). Sampling days are computed.
- Quarters are calendar quarters (Q1 = January to March). Field blanks carry the
  quarter they belong to.
- The network year is computed: year − start_year + 1 (GAPS started 2005, so 2026 is
  Y22; GAPS-MC started 2018, so 2026 is Y9). Each project stores its own start year.
- Summary grids and counts are views over the data, so they cannot drift from it.
