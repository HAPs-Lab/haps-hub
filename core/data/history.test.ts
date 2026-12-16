import { describe, expect, it } from 'vitest';
import { diffValues, formatValue } from './history';
import { networkYear } from './years';

describe('diffValues', () => {
  it('lists only changed fields and skips bookkeeping columns', () => {
    const before = { id: '1', name: 'GAPS', start_year: 2005, updated_at: 'a' };
    const after = { id: '1', name: 'GAPS network', start_year: 2005, updated_at: 'b' };
    expect(diffValues(before, after)).toEqual([
      { column: 'name', before: 'GAPS', after: 'GAPS network' },
    ]);
  });

  it('handles inserts and deletes', () => {
    expect(diffValues(null, { code: 'GAPS' })).toEqual([
      { column: 'code', before: null, after: 'GAPS' },
    ]);
    expect(diffValues({ code: 'GAPS' }, null)).toEqual([
      { column: 'code', before: 'GAPS', after: null },
    ]);
  });
});

describe('formatValue', () => {
  it('formats empty values and booleans plainly', () => {
    expect(formatValue(null)).toBe('(empty)');
    expect(formatValue(true)).toBe('yes');
    expect(formatValue(42)).toBe('42');
  });
});

describe('networkYear', () => {
  it('matches the GAPS and GAPS-MC rules', () => {
    expect(networkYear(2005, 2026)).toBe(22);
    expect(networkYear(2018, 2026)).toBe(9);
    expect(networkYear(2018, 2017)).toBeNull();
  });
});
