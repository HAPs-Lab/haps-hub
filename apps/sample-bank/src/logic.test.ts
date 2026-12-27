import { describe, expect, it } from 'vitest';
import type { SampleRow } from 'core/data';
import {
  bySample,
  cardColumns,
  cardLayout,
  doubt,
  isIncomplete,
  letterAfter,
  longName,
  meantSample,
  needsLetter,
  nextLetter,
  onlyNew,
  patternOf,
  planSamples,
  possibleEvents,
  sampleCode,
  sampleMatches,
  searchable,
  toSheet,
  twins,
  type YearPlan,
} from './logic';

let n = 0;
function row(part: Partial<SampleRow> = {}): SampleRow {
  return {
    id: `s${++n}`, project_id: 'p', kind: 'sample', site_id: 'site1', year: 2026, quarter: 2, extraction_date: null, sampler: 'PUF', replicate: null,
    sample_code: 'GAPS_AF91_Q2_2026_PUF', deployed_on: null, deployed_time: null, retrieved_on: null, retrieved_time: null, notes: null, needs_review: false,
    status: 'received', status_on: null, status_reason: null, status_detail: null, received_event_id: null, received_on: null, place: '22', event_needs_review: false,
    created_at: '', created_by: null, updated_at: '', updated_by: null, ...part,
  };
}
const place = { site_id: 'site1', kind: 'sample', year: 2026, quarter: 2, sampler: 'PUF' } as const;
const site = { site_code: 'GAPS-MC_WE01', short_code: 'WE01' };

describe('codes and letters', () => {
  it('previews the code the database builds', () => {
    expect(sampleCode(place, site, null)).toBe('GAPS-MC_WE01_Q2_2026_PUF');
    expect(sampleCode({ ...place, kind: 'field_blank' }, site, 'B')).toBe('GAPS-MC_FB_WE01_Q2_2026_PUF_B');
  });

  it('gives no letter to the first one, then B: the first counts as A', () => {
    expect(nextLetter([], place)).toBeNull();
    expect(nextLetter([row()], place)).toBe('B');
    expect(nextLetter([row({ replicate: 'A' }), row({ replicate: 'B' })], place)).toBe('C');
    expect(nextLetter([row({ replicate: 'B' })], place)).toBe('A');
    expect(nextLetter([row({ quarter: 3 }), row({ kind: 'field_blank' }), row({ sampler: 'SIP' })], place)).toBeNull();
  });

  it('keeps the letter of a corrected sample where it makes sense', () => {
    expect(letterAfter([row()], place, 'B')).toBe('B');
    expect(letterAfter([row(), row({ replicate: 'B' })], place, 'B')).toBe('C');
    expect(letterAfter([row({ quarter: 3 })], place, 'B')).toBeNull();
    expect(letterAfter([row()], place, null)).toBe('B');
    expect(letterAfter([row({ replicate: 'B' })], place, null)).toBeNull();
  });

  it('notices a sample without a letter once there is a second one', () => {
    const [first, second] = [row(), row({ replicate: 'B' })];
    expect(needsLetter([first, second], first)).toBe(true);
    expect(needsLetter([first, second], second)).toBe(false);
    expect(needsLetter([first, row({ quarter: 3 })], first)).toBe(false);
    expect(twins([second, first, row({ quarter: 3 })], second)).toEqual([first, second]);
  });

  it('names and sorts: sampler, blanks first, quarter, letter', () => {
    expect(longName(row({ kind: 'field_blank', replicate: 'A' }))).toBe('Field blank Q2 A');
    const all = [row({ sampler: 'SIP' }), row({ quarter: 3 }), row({ replicate: 'B' }), row({ replicate: 'A' }), row({ kind: 'field_blank', quarter: 3 })];
    expect(all.sort(bySample(['PUF', 'SIP'])).map((s) => `${s.sampler} ${longName(s)}`)).toEqual([
      'PUF Field blank Q3', 'PUF Q2 A', 'PUF Q2 B', 'PUF Q3', 'SIP Q2',
    ]);
  });
});

describe('what can happen', () => {
  it('depends on where the samples are', () => {
    expect(possibleEvents(['planned'])).toEqual(['sent', 'received', 'not_received']);
    expect(possibleEvents(['received', 'received'])).toEqual(['extracted', 'portion_taken', 'moved', 'shipped', 'archived']);
    // One by one, an arrival can be corrected.
    expect(possibleEvents(['received'])).toEqual(['extracted', 'portion_taken', 'moved', 'shipped', 'archived', 'not_received']);
    expect(possibleEvents(['extracted'])).not.toContain('not_received');
    expect(possibleEvents(['sent', 'received'])).toContain('extracted');
    expect(possibleEvents(['shipped'])).toContain('received');
    expect(possibleEvents(['not_received'])).toEqual(['received']);
  });
});

describe('likely mistakes', () => {
  const dates = (deployed_on: string | null, retrieved_on: string | null, part = {}) => doubt(row({ deployed_on, retrieved_on, ...part }));
  it('says nothing about good dates, also a few days outside the quarter', () => {
    expect(dates('2026-03-30', '2026-07-01')).toBeNull();
    expect(dates('2026-04-06', '2026-07-08')).toBeNull();
    expect(dates('2026-04-02', null)).toBeNull();
    expect(dates('2026-04-02', '2026-04-02', { kind: 'field_blank' })).toBeNull();
    expect(dates('2026-10-01', '2027-01-04', { quarter: 4 })).toBeNull();
  });
  it('notices swapped dates, wrong years and the wrong quarter', () => {
    expect(dates('2026-07-01', '2026-04-02')).toMatch(/before/);
    expect(dates('2026-04-02', '2027-07-01')).toMatch(/check the year/);
    expect(dates('2925-04-02', null)).toMatch(/year/);
    expect(dates('2026-07-01', '2026-10-01')).toBe('These dates are in Q3, not Q2');
  });
  it('knows what is missing', () => {
    expect(isIncomplete(row())).toBe(true);
    expect(isIncomplete(row({ deployed_on: '2026-04-01', retrieved_on: '2026-07-01' }))).toBe(false);
    expect(isIncomplete(row({ deployed_on: '2026-04-01', retrieved_on: '2026-07-01', place: null }))).toBe(true);
    expect(isIncomplete(row({ status: 'sent', place: null }))).toBe(false);
    expect(isIncomplete(row({ kind: 'lab_blank', status: 'extracted' }))).toBe(false);
  });
});

describe('search', () => {
  const sample = row({ sample_code: 'GAPS_AF05_Q2_2026_PUF' });
  const blank = row({ sample_code: 'GAPS_FB_AF05_Q2_2026_PUF', kind: 'field_blank' });
  const b = row({ sample_code: 'GAPS_AF05_Q2_2026_PUF_B', replicate: 'B' });
  const find = (q: string, list: SampleRow[]) => list.filter((s) => sampleMatches(q, s, searchable([s.sample_code])));

  it('Enter takes the sample, not its field blank', () => {
    const list = [blank, sample];
    expect(meantSample('af05 q2', find('af05 q2', list))).toBe(sample);
    expect(meantSample('af05 fb', find('af05 fb', list))).toBe(blank);
    expect(meantSample('GAPS_FB_AF05', find('GAPS_FB_AF05', list))).toBe(blank);
  });
  it('Enter takes nothing while several fit', () => {
    const list = [blank, sample, b];
    expect(meantSample('af05 q2', find('af05 q2', list))).toBeNull();
    expect(meantSample('af05 q2 b', find('af05 q2 b', list))).toBe(b);
    expect(meantSample('', list)).toBeNull();
  });
});

describe('planning a year', () => {
  const plan: YearPlan = {
    project_id: 'p', year: 2027, sampler: 'PUF', quarters: [3, 2], blanks: 'first', sites: ['site1', 'site2'], more: { site2: { samples: 2, blanks: 0 } },
  };
  const text = (l: ReturnType<typeof planSamples>) => l.map((s) => `${s.site_id} ${s.kind === 'field_blank' ? 'FB ' : ''}Q${s.quarter}${s.replicate ?? ''}`);

  it('lists blanks and samples of every site', () => {
    expect(text(planSamples(plan))).toEqual(['site1 FB Q2', 'site1 Q2', 'site1 Q3', 'site2 Q2A', 'site2 Q2B', 'site2 Q3A', 'site2 Q3B']);
    expect(text(planSamples({ ...plan, sites: ['site1'], blanks: 'each' }))).toEqual(['site1 FB Q2', 'site1 FB Q3', 'site1 Q2', 'site1 Q3']);
    expect(planSamples({ ...plan, quarters: [] })).toEqual([]);
  });

  it('leaves out what exists, with or without the letter A', () => {
    const existing = [row({ year: 2027 }), row({ year: 2027, site_id: 'site2', quarter: 3 }), row({ year: 2026, quarter: 3 })];
    expect(text(onlyNew(planSamples(plan), existing))).toEqual(['site1 FB Q2', 'site1 Q3', 'site2 Q2A', 'site2 Q2B', 'site2 Q3B']);
  });

  it('repeats a year: its sites, and where there were two', () => {
    const last = [row(), row({ kind: 'field_blank', replicate: 'A' }), row({ kind: 'field_blank', replicate: 'B' }), row({ site_id: 'site2' }), row({ site_id: null, kind: 'lab_blank' })];
    const { sites, more } = patternOf(last);
    expect([...sites]).toEqual(['site1', 'site2']);
    expect(more).toEqual({ site1: { samples: 1, blanks: 2 } });
  });
});

describe('site cards', () => {
  it('have the same places for every site', () => {
    const rows = [row({ quarter: 2 }), row({ site_id: 'site2', quarter: 3 }), row({ site_id: 'site2', kind: 'field_blank' }), row({ sampler: 'PDMS', quarter: 4 })];
    expect(cardColumns(rows, ['PUF', 'SIP', 'PDMS'])).toEqual([
      { sampler: 'PUF', places: ['FB', 'Q2', 'Q3'] },
      { sampler: 'PDMS', places: ['Q4'] },
    ]);
  });
  it('put the name wherever more cards fit in a row', () => {
    const three = { sampler: 'PUF', places: ['FB', 'Q2', 'Q3'] };
    expect(cardLayout([three])).toMatchObject({ above: false, aboveOnPhone: false });
    expect(cardLayout([three, { ...three, sampler: 'PDMS' }]).above).toBe(true);
  });
});

describe('toSheet', () => {
  it('has a line per sample, with the days worked out', () => {
    const [head, line] = toSheet(
      [row({ deployed_on: '2026-04-02', deployed_time: '09:15:00', retrieved_on: '2026-07-01' })],
      () => undefined,
      (s) => s,
      () => '',
    );
    expect(line).toHaveLength(head!.length);
    expect(line![head!.indexOf('Sampling days')]).toBe(90);
    expect(line![head!.indexOf('Returned')]).toBe('Y');
    expect(line![10]).toBe('09:15');
  });
});
