import { describe, expect, it } from 'vitest';
import type { BatchSample, ExtractionBatch, Step } from 'core/data';
import { byDay, countText, differences, matches, most, moveStep, parseVolume, placeStep, readProcedures, Sheet, shortName, stepProblem, tick, tidyStep, tileName } from './logic';
import { boxKey, EMPTY, type Shown } from './queue';

const step = (id: string, more: Partial<Step> = {}): Step => ({ id, day: 1, part: 0, kind: 'check', confirm: true, name: id, ...more });
const sample = (id: string, more: Partial<BatchSample> = {}): BatchSample => ({
  id, batch_id: 'b', position: 1, sample_id: `s${id}`, sample_code: `GAPS_AF9${id}_Q2_2026_PUF`, kind: 'sample', project_id: 'p', year: 2026, sampler: 'PUF',
  quarter: 2, replicate: null, extraction_date: null, short_code: `AF9${id}`, site_name: 'Example', ...more,
});
const blank = sample('0', { kind: 'lab_blank', short_code: null, quarter: null, replicate: 'B', extraction_date: '2026-12-27' });
const who = { person_id: 'me', done_on: '2026-12-27' };

describe('names', () => {
  it('fits a tile and a sentence', () => {
    expect(tileName(sample('1'))).toEqual(['AF91', 'Q2']);
    expect(tileName(sample('1', { kind: 'field_blank' }))).toEqual(['AF91', 'FB Q2']);
    expect(shortName(sample('1', { replicate: 'B' }))).toBe('AF91 Q2 B');
    expect(tileName(blank)).toEqual(['LB_B', 'lab blank']);
    expect(shortName(blank)).toBe('LB_20261227_B');
  });
  it('counts what is in a batch', () => {
    expect(countText([sample('1'), sample('2'), sample('3', { kind: 'field_blank' }), blank])).toBe('2 samples, 1 field blank, 1 lab blank');
    expect(countText([sample('1')], 2)).toBe('1 sample, 2 lab blanks');
    expect(countText([])).toBe('');
  });
});

describe('a batch sheet', () => {
  const std = step('std', { kind: 'standard', volume_ul: 100, role: 'surrogate' });
  const some = step('some', { kind: 'standard', volume_ul: 50, role: 'native', some: true });
  const read = step('read', { confirm: false });
  const late = step('late', { day: 2 });
  const items = [sample('1'), sample('2'), sample('3')];
  const sheet = (boxes: [string | null, Step, Partial<Shown['values']>][]) =>
    new Sheet(
      { id: 'b', steps: [read, late, std, some] } as ExtractionBatch,
      items,
      new Map(boxes.map(([item, s, v]) => [boxKey({ batch_id: 'b', item_id: item, step_id: s.id }), { values: { ...EMPTY, result: 'done' as const, ...v } }])),
    );
  const vial = (standard_id: string, n: number, volume_ul = 100) => ({ standard_id, vial: n, volume_ul });

  it('goes day by day, past instructions and steps for some samples', () => {
    expect(sheet([]).next?.id).toBe('std');
    expect(sheet(items.map((i) => [i.id, std, {}])).next?.id).toBe('late');
    expect(sheet([[null, std, { result: 'not_used' }]]).next?.id).toBe('late');
    expect(sheet([]).days).toEqual([1, 2]);
  });

  it('offers what most boxes of the step have', () => {
    const s = sheet([['1', std, vial('x', 1)], ['2', std, vial('y', 2, 90)], ['3', std, vial('y', 2)]]);
    expect(s.usual(std)).toEqual({ volume_ul: 100, standard_id: 'y', vial: 2, method: null });
    expect(sheet([]).usual(std)).toEqual({ volume_ul: 100, standard_id: null, vial: null, method: null });
  });

  it('says what is different about one box', () => {
    const name = (id: string | null, v: number | null) => `${id}${v}`;
    const usual = { volume_ul: 100, standard_id: 'x', vial: 1, method: null };
    expect(differences(std, tick(std, usual, who), usual, name)).toEqual([]);
    expect(differences(std, { ...tick(std, usual, who), volume_ul: 90, vial: 2 }, usual, name)).toEqual(['90 µL', 'x2']);
    expect(tick(late, usual, who)).toMatchObject({ result: 'done', volume_ul: null, standard_id: null, person_id: 'me' });
  });
});

describe('steps', () => {
  const list = [step('a'), step('b'), step('c', { day: 2 })];
  const ids = (steps: Step[]) => steps.map((s) => s.id + s.day).join(' ');
  it('move up, down and to the next day', () => {
    expect(ids(moveStep(list, 'a', 1))).toBe('b1 a1 c2');
    expect(ids(moveStep(list, 'b', 1))).toBe('a1 b2 c2');
    expect(ids(moveStep(list, 'a', -1))).toBe('a1 b1 c2');
  });
  it('go to the end of a day when new or moved there', () => {
    expect(ids(placeStep(list, step('d')))).toBe('a1 b1 d1 c2');
    expect(ids(placeStep(list, step('a', { day: 2 })))).toBe('b1 c2 a2');
    expect(placeStep(list, step('b', { name: 'New' }))[1]!.name).toBe('New');
  });
  it('keep only what belongs to their kind', () => {
    expect(tidyStep(step('a', { kind: 'ase', method: ' 13 ', volume_ul: 5, role: 'native', how: ' ' }))).toEqual({ id: 'a', day: 1, part: 0, kind: 'ase', confirm: true, name: 'a', method: '13' });
    expect(tidyStep(step('a', { kind: 'standard', confirm: false, volume_ul: 5, role: 'native' })).confirm).toBe(true);
    expect(stepProblem(step('a', { kind: 'standard', role: 'native' }))).toMatch('volume');
    expect(stepProblem(step(' '))).toMatch('name');
  });
  it('sort by day and keep their order in it', () => {
    expect(ids(byDay([step('c', { day: 2 }), step('b'), step('a')]))).toBe('b1 a1 c2');
  });
});

describe('small things', () => {
  it('reads volumes with a point or a comma', () => {
    expect([parseVolume('12,5'), parseVolume(' 100 '), parseVolume('0'), parseVolume('x'), parseVolume('')]).toEqual([12.5, 100, null, null, null]);
  });
  it('finds every word', () => {
    expect(matches('af91 2026', 'GAPS_AF91', '2026')).toBe(true);
    expect(matches('af91 2025', 'GAPS_AF91', '2026')).toBe(false);
    expect(matches('', 'x')).toBe(true);
  });
  it('takes the most frequent', () => {
    expect([most([1, 2, 2]), most([1, 2]), most([])]).toEqual([2, 1, undefined]);
  });
});

describe('procedures from a file', () => {
  const file = (change: object = {}, s: object = {}) =>
    JSON.stringify([{ code: 'X-1', title: 'Example', sampler: 'PUF', parts: ['Half'], steps: [{ day: 1, kind: 'standard', name: 'Mix', volume_ul: 10, role: 'surrogate', ...s }], ...change }]);
  const read = (text: string) => readProcedures(text, ['PUF'], ['surrogate']);
  it('gives steps an id and fills in the rest', () => {
    const [p] = read(file());
    expect(p).toMatchObject({ code: 'X-1', parts: ['Half'], steps: [{ part: 0, confirm: true, name: 'Mix' }] });
    expect(p!.steps[0]!.id).toHaveLength(8);
  });
  it('says what is wrong', () => {
    expect(() => read('hello')).toThrow('not a file');
    expect(() => read('{}')).toThrow('not a file');
    expect(() => read(file({ sampler: 'ABC' }))).toThrow('X-1: there is no sampler "ABC"');
    expect(() => read(file({}, { volume_ul: 0 }))).toThrow('"Mix": Enter the volume');
    expect(() => read(file({}, { part: 2 }))).toThrow('part that is not there');
    expect(() => read(file({}, { role: 'other' }))).toThrow('no use "other"');
    expect(() => read(file({ steps: [] }))).toThrow('no steps');
  });
});
