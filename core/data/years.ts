/**
 * Network year number from the calendar year: GAPS started in 2005 (2026 is Y22),
 * GAPS-MC in 2018 (2026 is Y9). Each project stores its own start_year.
 */
export function networkYear(startYear: number, year: number): number | null {
  const n = year - startYear + 1;
  return n >= 1 ? n : null;
}
