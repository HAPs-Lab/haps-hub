import { describe, expect, it } from 'vitest';
import { toCsv } from './csv';
import { formatValue, recordName } from './history';
import { linkedKeys } from './linked';

const person = '00000000-0000-4000-b000-000000000001';
const site = '00000000-0000-4000-b000-000000000002';
const names = { [person]: 'Maya Example', [site]: 'GAPS_AF91' };

describe('names of linked records', () => {
  it('collects each key once, by table', () => {
    const keys = linkedKeys([
      { old_values: null, new_values: { person_id: person, site_id: site, notes: 'x' } },
      { old_values: { person_id: person }, new_values: { person_id: null } },
    ]);
    expect([...keys.get('people')!]).toEqual([person]);
    expect([...keys.get('sites')!]).toEqual([site]);
  });

  it('shows names instead of internal keys', () => {
    expect(formatValue(person, names)).toBe('Maya Example');
    expect(formatValue(person)).toBe('linked');
    expect(recordName({ person_id: person, site_id: site }, names)).toBe('Maya Example, GAPS_AF91');
    expect(recordName({ site_code: 'GAPS_AF91', name: 'Example Hill' })).toBe('GAPS_AF91 Example Hill');
    expect(recordName({ person_id: person })).toBe('Record');
    expect(recordName({ project_id: site, year: 2010, quarter: 2, sampler: 'SIP' }, { [site]: 'GAPS' })).toBe('GAPS 2010 Q2 SIP');
    expect(recordName({ project_id: site, year: 2026, quarter: 2, sampler: 'PUF', sample_code: 'GAPS_AF91_Q2_2026_PUF' })).toBe('GAPS_AF91_Q2_2026_PUF');
    expect(recordName({ sample_id: site, event: 'not_received' }, { [site]: 'GAPS_AF91_Q2_2026_PUF' })).toBe('GAPS_AF91_Q2_2026_PUF, not received');
    expect(recordName({ project_id: site, year: 2010, note: 'x' }, { [site]: 'GAPS' })).toBe('GAPS 2010 comment');
  });
});

describe('toCsv', () => {
  it('quotes what needs it and defuses formulas, but not negative numbers', () => {
    expect(toCsv([['a,b', 'say "hi"', null, -1.5], ['=1+1', '-x', true, 0]])).toBe(
      '"a,b","say ""hi""",,-1.5\r\n\'=1+1,\'-x,true,0',
    );
  });
});
