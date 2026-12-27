/** Days as the database stores them ("2026-04-02"), never shifted by a time zone. */

const at = (day: string) => new Date(`${day}T12:00:00`);
const iso = (d: Date) =>
  `${String(d.getFullYear()).padStart(4, '0')}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Today where the person is. */
export const today = () => iso(new Date());

export function addDays(day: string, n: number): string {
  const d = at(day);
  d.setDate(d.getDate() + n);
  return iso(d);
}

/** Whole days from one day to another; negative if the second one is earlier. */
export function daysBetween(from: string, to: string): number {
  return Math.round((at(to).getTime() - at(from).getTime()) / 86_400_000);
}

/** "Apr 2, 2026" */
export function dayText(day: string): string {
  return at(day).toLocaleDateString('en-CA', { day: 'numeric', month: 'short', year: 'numeric' });
}

/** "Apr 2" */
export function shortDay(day: string): string {
  return at(day).toLocaleDateString('en-CA', { day: 'numeric', month: 'short' });
}

/** "09:15" from the "09:15:00" the database gives. */
export const shortTime = (time: string | null) => time?.slice(0, 5) ?? null;

/** "2026-04" of a day. */
export const monthOf = (day: string) => day.slice(0, 7);

export function addMonths(month: string, n: number): string {
  const d = at(`${month}-01`);
  d.setMonth(d.getMonth() + n);
  return monthOf(iso(d));
}

/** "April 2026" */
export function monthText(month: string): string {
  return at(`${month}-01`).toLocaleDateString('en-CA', { month: 'long', year: 'numeric' });
}

/** The days of a month, and how many places are empty before the first one (weeks start on Monday). */
export function monthDays(month: string): { blanks: number; days: string[] } {
  const first = at(`${month}-01`);
  const count = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  return {
    blanks: (first.getDay() + 6) % 7,
    days: Array.from({ length: count }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`),
  };
}
