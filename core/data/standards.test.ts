import { describe, expect, it } from 'vitest';
import { changedFieldNames, diffValues, fieldLabel, recordName } from './history';
import { linkedKeys } from './linked';
import { vialCode, type Recipe } from './standards';

const chem = '00000000-0000-4000-b000-000000000001';
const parent = '00000000-0000-4000-b000-000000000002';
const names = { [chem]: 'Example A', [parent]: 'AB301' };
const recipe: Recipe = {
  final_volume_ul: 10000,
  sources: [
    { volume_ul: 200, vendor: 'Vendor X', catalogue_code: 'X-1', solvent: 'MeOH', chemicals: [{ chemical_id: chem, concentration_pg_ul: 50000 }] },
    { volume_ul: 1000, standard_id: parent, vial: 2 },
  ],
  solvents: [
    { solvent: 'ISO', volume_ul: 8000 },
    { solvent: 'EA', volume_ul: 800 },
  ],
};
const standard = { code: 'AB302', name: 'Example mix', vials: 3, empty_vials: [1, 3], recipe };

describe('standards in histories', () => {
  it('shows a recipe line by line, with names', () => {
    const lines = diffValues(null, standard).map((c) => `${fieldLabel(c.column, names)}: ${String(c.after)}`);
    expect(lines).toContain('Example A: 200 µL at 50,000 pg/µL (Vendor X X-1 in MeOH)');
    expect(lines).toContain('AB301: 1,000 µL of vial b');
    expect(lines).toContain('final volume: 10,000 µL');
    expect(lines).toContain('EA: 800 µL');
    expect(lines).toContain('empty vials: a, c');
  });

  it('lists only the lines that changed, and calls them the recipe', () => {
    const solvents = [{ solvent: 'ISO', volume_ul: 8800 }];
    const next = { ...standard, recipe: { ...recipe, solvents } };
    expect(diffValues(standard, next)).toEqual([
      { column: 'recipe:solvent:EA', before: '800 µL', after: null },
      { column: 'recipe:solvent:ISO', before: '8,000 µL', after: '8,800 µL' },
    ]);
    expect(changedFieldNames([{ old_values: standard, new_values: next }])).toBe('recipe');
    expect(changedFieldNames([{ old_values: standard, new_values: { ...standard, empty_vials: [] } }])).toBe('empty vials');
  });

  it('keeps the same chemical from two bottles apart', () => {
    const twice = { ...recipe, sources: [recipe.sources[0]!, recipe.sources[0]!] };
    const labels = diffValues(null, { ...standard, recipe: twice }).map((c) => fieldLabel(c.column, names));
    expect(labels.filter((l) => l === 'Example A')).toHaveLength(2);
  });

  it('finds the records a recipe links to, and names the standard', () => {
    const keys = linkedKeys([{ old_values: null, new_values: standard }]);
    expect([...keys.get('chemicals')!]).toEqual([chem]);
    expect([...keys.get('standards')!]).toEqual([parent]);
    expect(recordName({ ...standard, recipe: null })).toBe('AB302 Example mix');
  });
});

describe('vialCode', () => {
  it('uses letters only when there are several vials', () => {
    expect(vialCode({ code: 'AB301', vials: 3 }, 3)).toBe('AB301c');
    expect(vialCode({ code: 'AB301', vials: 1 }, 1)).toBe('AB301');
  });
});
