import { describe, expect, it } from 'vitest';
import type { CalendarEntry, CalendarNote, Project } from 'core/data';
import { buildYears, covering, defaultStatus, entryText, nextYear, quartersText, toLines, toTable, type CalendarYear } from './logic';

const project = (id: string, code: string, start_year: number | null) => ({ id, code, start_year }) as Project;
const gaps = project('p1', 'GAPS', 2005);
const mc = project('p2', 'GAPS-MC', 2018);
const entry = (e: Partial<CalendarEntry>) =>
  ({ project_id: 'p1', year: 2020, quarter: 1, last_quarter: e.quarter ?? 1, sampler: 'PUF', archive: false, status: 'executed', removed: false, needs_review: false, ...e }) as CalendarEntry;
const note = (n: Partial<CalendarNote>) => ({ project_id: 'p1', year: 2020, note: 'x', needs_review: false, ...n }) as CalendarNote;
const yearsOf = (entries: CalendarEntry[], notes: CalendarNote[] = [], added: number[] = []) =>
  buildYears([gaps, mc], entries, notes, 2026, new Set(added));
const top = (...args: Parameters<typeof yearsOf>) => yearsOf(...args)[0]!.year;

describe('years on the calendar', () => {
  it('goes from the first network to the last year with something in it, newest first', () => {
    const years = yearsOf([entry({ year: 2024 })]);
    expect(years.map((y) => y.year)).toEqual(Array.from({ length: 20 }, (_, i) => 2024 - i));
    expect(years.some((y) => y.blank)).toBe(false);
    expect(top([entry({ year: 2030, status: 'cancelled' })])).toBe(2030);
    expect(top([entry({ year: 2024 })], [note({ year: 2028 })])).toBe(2028);
  });

  it('goes up to this year while the calendar is empty', () => {
    expect(top([])).toBe(2026);
  });

  it('does not count what was taken off or cleared, unless it waits for approval', () => {
    const base = entry({ year: 2024 });
    expect(top([base, entry({ year: 2030, removed: true })], [note({ year: 2030, note: null })])).toBe(2024);
    expect(top([base, entry({ year: 2030, removed: true, needs_review: true })])).toBe(2030);
  });

  it('adds blank years after the data, which can go again until something is in them', () => {
    const data = [entry({ year: 2024 })];
    const blanks = (years: CalendarYear[]) => years.filter((y) => y.blank).map((y) => y.year);
    expect(nextYear(yearsOf(data))).toBe(2025);
    expect(blanks(yearsOf(data, [], [2025, 2026]))).toEqual([2026, 2025]);
    expect(nextYear(yearsOf(data, [], [2025, 2026]))).toBe(2027);
    // One taken away in the middle is the next to come back.
    expect(blanks(yearsOf(data, [], [2026]))).toEqual([2026]);
    expect(nextYear(yearsOf(data, [], [2026]))).toBe(2025);
    // Filled in: no longer blank, and neither is any year before it.
    expect(blanks(yearsOf([...data, entry({ year: 2026 })], [], [2025, 2026, 2027]))).toEqual([2027]);
    expect(nextYear(yearsOf([entry({ year: 2100 })]))).toBeNull();
  });

  it('starts each network in its own first year and numbers its years', () => {
    const at = (year: number) => yearsOf([]).find((y) => y.year === year)!.networks.map((n) => [n.project.code, n.number]);
    expect(at(2017)).toEqual([['GAPS', 13]]);
    expect(at(2018)).toEqual([['GAPS', 14], ['GAPS-MC', 1]]);
    expect(yearsOf([entry({ project_id: 'p2', year: 2016 })]).find((y) => y.year === 2016)!.networks).toHaveLength(2);
  });
});

describe('entries', () => {
  it('are executed once their last quarter is over', () => {
    const today = new Date(2026, 3, 1);
    expect(defaultStatus(2026, 1, today)).toBe('executed');
    expect(defaultStatus(2026, 2, today)).toBe('planned');
    expect(defaultStatus(2025, 4, today)).toBe('executed');
    expect(defaultStatus(2025, 4, new Date(2025, 11, 31))).toBe('planned');
  });

  it('show in every quarter they cover', () => {
    const long = entry({ quarter: 2, last_quarter: 4 });
    expect([1, 2, 3, 4].map((q) => covering([long], q).length)).toEqual([0, 1, 1, 1]);
  });

  it('share lines when they do not overlap, whole-year samples first', () => {
    const [a, b, c, d] = [
      entry({ quarter: 2, sampler: 'SIP' }),
      entry({ quarter: 1, last_quarter: 4, sampler: 'PUFmetal' }),
      entry({ quarter: 2, sampler: 'PUF' }),
      entry({ quarter: 3, sampler: 'SIP' }),
    ] as const;
    expect(toLines([a, b, c, d], ['PUF', 'SIP', 'PUFmetal'])).toEqual([[b], [c, d], [a]]);
  });

  it('read well', () => {
    expect(quartersText({ quarter: 1, last_quarter: 4 })).toBe('whole year');
    expect(quartersText({ quarter: 2, last_quarter: 4 })).toBe('Q2 to Q4');
    expect(entryText(entry({ archive: true, status: 'planned' }))).toBe('PUF, archive, planned');
    expect(entryText(entry({ last_quarter: 4 }), true)).toBe('PUF, whole year');
  });
});

it('exports one row per network and year', () => {
  const table = toTable(yearsOf([entry({ archive: true }), entry({ sampler: 'SIP', status: 'planned' }), entry({ quarter: 3, removed: true })], [note({})]));
  expect(table.find((r) => r[0] === 2020 && r[1] === 'GAPS')).toEqual([2020, 'GAPS', 16, 'PUF, archive, executed; SIP, planned', '', '', '', 'x']);
});
