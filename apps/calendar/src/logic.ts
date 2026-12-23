/** Rules of the calendar without screens or database calls. Covered by logic.test.ts. */
import { friendlyError, networkYear, type CalendarEntry, type CalendarNote, type ErrorRules, type Project } from 'core/data';

export const QUARTERS = [1, 2, 3, 4] as const;

/** Where an entry belongs; this never changes once it is saved. */
export type EntryPlace = Pick<CalendarEntry, 'project_id' | 'year' | 'quarter' | 'sampler'>;

/** What people change on an entry. */
export type EntryChange = Partial<Pick<CalendarEntry, 'last_quarter' | 'archive' | 'status' | 'removed'>>;

export type EntryDraft = EntryPlace & Pick<CalendarEntry, 'last_quarter' | 'archive' | 'status'>;

/** One line of the calendar: a network in a year. */
export interface NetworkYear {
  project: Project;
  year: number;
  /** Year of the network (GAPS 2026 is 22). */
  number: number | null;
  /** Includes entries taken off the calendar; see onCalendar() and shown(). */
  entries: CalendarEntry[];
  note?: CalendarNote;
}

export const onCalendar = (e: CalendarEntry) => !e.removed;

/** Also shows what was taken off while that still waits for approval. */
export const shown = (e: CalendarEntry) => !e.removed || e.needs_review;

export interface CalendarYear {
  year: number;
  networks: NetworkYear[];
  /** Added by hand and still without anything in it: can be taken away again. */
  blank: boolean;
}

/**
 * The years to show, newest first: from the start of the first network to the last year
 * with something in it, and the ones added by hand after that. An empty calendar goes up
 * to this year.
 */
export function buildYears(
  projects: Project[],
  entries: CalendarEntry[],
  notes: CalendarNote[],
  thisYear: number,
  added: ReadonlySet<number> = new Set(),
): CalendarYear[] {
  const used = [...entries.filter(shown), ...notes.filter((n) => n.note || n.needs_review)].map((r) => r.year);
  const lastUsed = used.length > 0 ? Math.max(...used) : thisYear;
  const last = Math.max(lastUsed, ...added);
  const first = Math.min(lastUsed, ...projects.flatMap((p) => p.start_year ?? []), ...used);

  const years: CalendarYear[] = [];
  for (let year = last; year >= first; year--) {
    if (year > lastUsed && !added.has(year)) continue;
    const networks = projects.flatMap((project): NetworkYear[] => {
      const own = entries.filter((e) => e.year === year && e.project_id === project.id);
      const note = notes.find((n) => n.year === year && n.project_id === project.id);
      const started = project.start_year === null || year >= project.start_year;
      if (!started && !own.some(shown) && !note?.note) return [];
      const number = project.start_year === null ? null : networkYear(project.start_year, year);
      return [{ project, year, number, entries: own, note }];
    });
    years.push({ year, networks, blank: year > lastUsed });
  }
  return years;
}

/** The year the add button brings: the first one after the data that is not on screen, up to 2100. */
export function nextYear(years: CalendarYear[]): number | null {
  const onScreen = new Set(years.map((y) => y.year));
  let next = Math.max(...years.filter((y) => !y.blank).map((y) => y.year)) + 1;
  while (onScreen.has(next)) next++;
  return next <= 2100 ? next : null;
}

/** The last day of a quarter has passed. */
export function isOver(year: number, quarter: number, today: Date): boolean {
  return today >= new Date(year, quarter * 3, 1);
}

/** What a new entry most likely is. */
export function defaultStatus(year: number, lastQuarter: number, today: Date): string {
  return isOver(year, lastQuarter, today) ? 'executed' : 'planned';
}

/** Entries that cover this quarter, also those that started earlier. */
export function covering(entries: CalendarEntry[], quarter: number): CalendarEntry[] {
  return entries.filter((e) => e.quarter <= quarter && quarter <= e.last_quarter);
}

/**
 * Puts entries on as few lines as possible without overlaps, longest first, so that a
 * whole-year sample is one bar with the quarterly ones under it. Returns the line of each.
 */
export function toLines<T extends Pick<CalendarEntry, 'quarter' | 'last_quarter' | 'sampler'>>(
  entries: T[],
  samplers: string[],
): T[][] {
  const order = (e: T) => (samplers.includes(e.sampler) ? samplers.indexOf(e.sampler) : samplers.length);
  const sorted = [...entries].sort(
    (a, b) =>
      b.last_quarter - b.quarter - (a.last_quarter - a.quarter) || order(a) - order(b) || a.quarter - b.quarter,
  );
  const lines: T[][] = [];
  for (const e of sorted) {
    const free = lines.find((line) => line.every((o) => o.last_quarter < e.quarter || e.last_quarter < o.quarter));
    if (free) free.push(e);
    else lines.push([e]);
  }
  return lines;
}

/** "Q2", "Q2 to Q4" or "whole year". */
export function quartersText({ quarter, last_quarter }: Pick<CalendarEntry, 'quarter' | 'last_quarter'>): string {
  if (quarter === 1 && last_quarter === 4) return 'whole year';
  return quarter === last_quarter ? `Q${quarter}` : `Q${quarter} to Q${last_quarter}`;
}

/** "SIP, archive, planned": an entry in words. Executed goes without saying when `short`. */
export function entryText(
  e: Pick<CalendarEntry, 'quarter' | 'last_quarter' | 'sampler' | 'archive' | 'status'>,
  short = false,
): string {
  return [
    e.sampler,
    e.archive && 'archive',
    e.quarter !== e.last_quarter && quartersText(e),
    !(short && e.status === 'executed') && e.status,
  ]
    .filter(Boolean)
    .join(', ');
}

/** The calendar as a table, one row per network and year; the import page reads it back. Without blank years. */
export function toTable(years: CalendarYear[]): (string | number | null)[][] {
  return [
    ['Year', 'Network', 'Network year', 'Q1', 'Q2', 'Q3', 'Q4', 'Comments'],
    ...years.filter((y) => !y.blank).flatMap(({ year, networks }) =>
      networks.map(({ project, number, entries, note }) => [
        year,
        project.code,
        number,
        ...QUARTERS.map((q) =>
          entries
            .filter((e) => onCalendar(e) && e.quarter === q)
            .map((e) => entryText(e))
            .join('; '),
        ),
        note?.note ?? null,
      ]),
    ),
  ];
}

/** What went wrong with a save. The calendar refreshes by itself, so nobody has to reload. */
export function calendarError(error: unknown): string {
  const text = friendlyError(error, CALENDAR_RULES);
  return text.startsWith('Someone else changed this record')
    ? 'Someone else just changed this. The calendar shows their version; make your change again if it is still needed.'
    : text;
}

export const CALENDAR_RULES: ErrorRules = {
  '23505': () => 'Someone else just added this. Look at the calendar again.',
};
