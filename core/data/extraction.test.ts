import { describe, expect, it } from 'vitest';
import { stepText, type Step } from './extraction';
import { changedFieldNames, diffValues, fieldLabel, recordName } from './history';

const mix: Step = { id: 'a', day: 1, part: 0, kind: 'standard', confirm: true, name: 'Example mix', volume_ul: 100, role: 'surrogate' };
const run: Step = { id: 'b', day: 2, part: 1, kind: 'ase', confirm: true, name: 'ASE run', method: '91', sequence: '9' };
const read: Step = { id: 'c', day: 2, part: 0, kind: 'check', confirm: false, name: 'Rinse', how: 'Three times' };
const procedure = (steps: Step[]) => ({ code: 'X-1', title: 'Example', parts: ['Half'], steps });

describe('steps in the history', () => {
  it('says a step in words', () => {
    expect(stepText(mix)).toBe('Example mix, day 1, 100 µL, surrogate');
    expect(stepText(run, ['Half'])).toBe('ASE run, day 2, Half, method 91, sequence 9');
    expect(stepText(read)).toBe('Rinse, day 2, instruction only, Three times');
  });

  it('shows only the steps that changed', () => {
    const changes = diffValues(procedure([mix, run]), procedure([{ ...mix, volume_ul: 90 }, run]));
    expect(changes).toEqual([{ column: 'step:a', before: 'Example mix, day 1, 100 µL, surrogate', after: 'Example mix, day 1, 90 µL, surrogate' }]);
    expect(fieldLabel('step:a')).toBe('step');
    expect(changedFieldNames([{ old_values: procedure([mix]), new_values: procedure([run]) }])).toBe('steps');
  });

  it('says so when only the order changed', () => {
    expect(diffValues(procedure([mix, run]), procedure([run, mix]))).toEqual([{ column: 'steps_order', before: 'Example mix, ASE run', after: 'ASE run, Example mix' }]);
    expect(diffValues(procedure([mix, run]), procedure([mix, run]))).toEqual([]);
  });
});

describe('names of records', () => {
  it('of the Extraction Tracker', () => {
    expect(recordName(procedure([mix]))).toBe('Example (X-1)');
    expect(recordName({ batch_code: 'GAPS_PUF_2026_20261227', project_id: 'p', year: 2026, sampler: 'PUF', steps: [] })).toBe('GAPS_PUF_2026_20261227');
    const box = { batch_id: 'b1', item_id: 'i1', step_id: 'a', result: 'done' };
    expect(recordName(box, { i1: 'GAPS_AF91_Q2_2026_PUF', 'step:b1:a': 'Example mix' })).toBe('GAPS_AF91_Q2_2026_PUF, Example mix');
  });

  it('shows a value that was not kept in words', () => {
    const box = { batch_id: 'b1', step_id: 'a', result: 'done', not_kept: null };
    expect(diffValues(box, { ...box, not_kept: { result: 'done', volume_ul: 60 } })).toEqual([{ column: 'not_kept', before: null, after: 'Done, 60 µL' }]);
  });
});
