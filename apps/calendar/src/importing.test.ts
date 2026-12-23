import { describe, expect, it } from 'vitest';
import type { CalendarEntry, CalendarNote, Project } from 'core/data';
import { matchColumns, toRows, toSheet, type SheetCell } from 'core/import';
import { CALENDAR_FIELDS, checkCalendar, readQuarter, type CalendarContext } from './importing';
import { buildYears, toTable } from './logic';

const samplers = ['PUF', 'PUFmetal', 'SIP'];
const statuses = ['planned', 'executed', 'cancelled'];
const ctx: CalendarContext = {
  projects: [
    { id: 'p1', code: 'GAPS', start_year: 2005 },
    { id: 'p2', code: 'GAPS-MC', start_year: 2018 },
  ] as Project[],
  samplers,
  statuses,
  entries: [],
  notes: [],
  today: new Date(2026, 5, 1),
};
const read = (text: string) => readQuarter(text, 2, samplers, statuses);
/** Goes the whole way a file does, with made-up rows. */
function check(rows: SheetCell[][], more: Partial<CalendarContext> = {}) {
  const sheet = toSheet('Example', [['Year', '#', 'Sites', 'Q1', 'Q2', 'Q3', 'Q4', 'Comments'], ...rows]);
  return checkCalendar(toRows(sheet, matchColumns(sheet.headers, CALENDAR_FIELDS)), { ...ctx, ...more });
}

describe('the text of a quarter', () => {
  it('reads samplers and the words that describe them', () => {
    expect(read('PUF archive SIP').entries).toEqual([
      { quarter: 2, last_quarter: 2, sampler: 'PUF', archive: true },
      { quarter: 2, last_quarter: 2, sampler: 'SIP', archive: false },
    ]);
    expect(read('PUF metals').entries.map((e) => e.sampler)).toEqual(['PUFmetal']);
    expect(read('PUF metals (integrated)').entries).toEqual([{ quarter: 2, last_quarter: 4, sampler: 'PUFmetal', archive: false }]);
    expect(read('SIP, planned; pufmetal, Q2 to Q3, cancelled').entries).toMatchObject([
      { sampler: 'SIP', status: 'planned' },
      { sampler: 'PUFmetal', status: 'cancelled', last_quarter: 3 },
    ]);
  });

  it('reports words it does not know', () => {
    expect(read('archive PUF maybe').unknown).toEqual(['archive', 'maybe']);
    expect(read('SIP metals').unknown).toEqual(['metals']);
  });
});

describe('the rows of a file', () => {
  it('joins the rows of a year and carries the year down', () => {
    const rows = check([
      [2019, 'Y15', 'Core', 'PUF', 'PUF', null, 'SIP', 'Example'],
      [null, null, null, 'archive', 'SIP', null, null, 'comment'],
      [null, 'Y2', 'MC', null, null, 'PUF', null, null],
      [null, null, null, null, null, 'metals', null, null],
      [2020, 'Y16', 'Core', null, null, null, null, null],
    ]);
    expect(rows.map((r) => [r.line, r.title, r.problems])).toEqual([[2, 'GAPS 2019', []], [4, 'GAPS-MC 2019', []]]);
    expect(rows[0]!.meta).toBe('Q1 PUF, archive · Q2 PUF + SIP · Q4 SIP');
    expect(rows[0]!.record!.note).toEqual({ project_id: 'p1', year: 2019, note: 'Example comment' });
    expect(rows[1]!.record!.entries).toEqual([
      { project_id: 'p2', year: 2019, quarter: 3, last_quarter: 3, sampler: 'PUFmetal', archive: false, status: 'executed' },
    ]);
  });

  it('takes past quarters as executed and later ones as planned', () => {
    const [row] = check([[2026, '', 'GAPS', 'SIP', 'SIP', null, null, null]]);
    expect(row!.record!.entries.map((e) => e.status)).toEqual(['executed', 'planned']);
  });

  it('reports what cannot be added', () => {
    const problems = check([
      ['20x9', '', 'Core', 'PUF', null, null, null, null],
      [2019, '', 'Other', 'PUF', null, null, null, null],
      [2019, '', 'Core', 'PUF SIP PUF', 'xyz', null, null, null],
      [2018, '', 'Core', 'PUF', null, null, null, null],
      [2018, '', 'Core', 'SIP', null, null, null, null],
    ]).map((r) => r.problems);
    expect(problems).toEqual([
      ['"20x9" is not a year.'],
      ['There is no network "Other" in the Hub.'],
      ['Q1: PUF is there twice.', 'Q2: "xyz" is not understood.'],
      [],
      ['GAPS 2018 is also in row 5.'],
    ]);
  });

  it('only adds what is not in the Hub yet', () => {
    const entries = [{ project_id: 'p1', year: 2018, quarter: 1, sampler: 'PUF', removed: true }] as CalendarEntry[];
    const notes = [{ project_id: 'p1', year: 2018, note: null }] as CalendarNote[];
    const [part, all] = [
      check([[2018, '', 'Core', 'PUF', 'SIP', null, null, 'x']], { entries, notes })[0]!,
      check([[2018, '', 'Core', 'PUF', null, null, null, null]], { entries, notes })[0]!,
    ];
    expect(part.record!.entries.map((e) => e.sampler)).toEqual(['SIP']);
    expect(part.record!.note).toBeNull();
    expect(part.notes).toEqual(['Already in the Hub, so skipped: PUF in Q1, the comment.']);
    expect(all.exists).toBe(true);
  });

  it('reads back the exported calendar', () => {
    const saved = [
      { project_id: 'p1', year: 2019, quarter: 1, last_quarter: 4, sampler: 'PUFmetal', archive: false, status: 'executed' },
      { project_id: 'p1', year: 2019, quarter: 2, last_quarter: 2, sampler: 'SIP', archive: true, status: 'cancelled' },
      { project_id: 'p1', year: 2019, quarter: 2, last_quarter: 3, sampler: 'PUF', archive: false, status: 'planned' },
    ];
    const [head, ...rows] = toTable(buildYears(ctx.projects, saved as CalendarEntry[], [], 2026));
    const sheet = toSheet('Export', [head!, ...rows]);
    const [back] = checkCalendar(toRows(sheet, matchColumns(sheet.headers, CALENDAR_FIELDS)), ctx);
    expect(back!.problems).toEqual([]);
    expect(back!.record!.entries).toEqual(saved);
  });
});
