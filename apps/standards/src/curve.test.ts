import { describe, expect, it } from 'vitest';
import type { CalibrationCurve, Recipe, Standard } from 'core/data';
import { curveChange, curveSolvents, curveStrips, curvesWith, curveTable, levelContents, mainConcentration, nativeLevels, runsOf, stockOf, type Known } from './curve';
import { allContents } from './recipe';

// Made-up values: a stock of 1,000 pg/µL, its 1:10, a surrogate of 500.
const bottle = (chemicals: [string, number][], volume_ul: number) => ({
  volume_ul,
  chemicals: chemicals.map(([chemical_id, concentration_pg_ul]) => ({ chemical_id, concentration_pg_ul })),
});
const stock = (chemicals: [string, number][]): Recipe => ({
  final_volume_ul: 1000,
  sources: [bottle(chemicals, 100)],
  solvents: [{ solvent: 'ISO', volume_ul: 900 }],
});
const tenth = (standard_id: string): Recipe => ({
  final_volume_ul: 1000,
  sources: [{ standard_id, volume_ul: 100 }],
  solvents: [{ solvent: 'ISO', volume_ul: 900 }],
});
const standard = (id: string, standard_role: string | null, recipe: Recipe | null, more: Partial<Standard> = {}) =>
  ({ id, code: id.toUpperCase(), name: `Example ${id}`, number: null, standard_role, vials: 1, empty_vials: [], recipe, ...more }) as Standard;
const know = (standards: Standard[]): Known => ({
  standards,
  standard: (id) => standards.find((s) => s.id === id),
  contents: allContents(standards),
});

const known = know([
  standard('high', 'native', stock([['a', 10000], ['b', 10000]])),
  standard('low', 'native', tenth('high')),
  standard('sur', 'surrogate', stock([['s', 5000]])),
]);
const level = (id: string, volume: number, vial?: number) => ({
  sources: [
    { standard_id: id, volume_ul: volume, ...(vial ? { vial } : {}) },
    { standard_id: 'sur', volume_ul: 40 },
  ],
  solvents: [{ solvent: 'ISO', volume_ul: 600 }, { solvent: 'EA', volume_ul: 360 - volume }].filter((s) => s.volume_ul > 0),
});
const curve = { final_volume_ul: 1000, levels: [level('low', 10), level('low', 100), level('high', 50)] } as CalibrationCurve;

describe('concentrations of a curve', () => {
  it('follow from the volumes and the standards', () => {
    const inside = levelContents(curve, known.contents);
    expect(inside.map((c) => c.chemicals.get('a'))).toEqual([1, 10, 50].map((x) => expect.closeTo(x, 9)));
    expect(inside.map((c) => c.chemicals.get('s'))).toEqual([20, 20, 20].map((x) => expect.closeTo(x, 9)));
  });

  it('is called after its natives, not its surrogate', () => {
    expect(nativeLevels(curve, known).map((m) => m!.value)).toEqual([1, 10, 50].map((x) => expect.closeTo(x, 9)));
  });

  it('takes standards without a use when nothing is called native', () => {
    const plain = know([standard('low', null, stock([['a', 1000]])), standard('high', null, stock([['a', 1000]])), standard('sur', 'surrogate', stock([['s', 5000]]))]);
    expect(nativeLevels(curve, plain)[0]!.value).toBeCloseTo(1, 9);
    expect(nativeLevels(curve, know([standard('sur', 'surrogate', null)]))).toEqual([null, null, null]);
  });

  it('finds the concentration most chemicals share', () => {
    const of = (...values: number[]) => mainConcentration({ chemicals: new Map(values.map((v, i) => [String(i), v])) });
    expect(of(5, 5)).toEqual({ value: 5, same: true });
    expect(of(5, 5, 10)).toEqual({ value: 5, same: false });
    expect(of(5, 10)).toEqual({ value: 10, same: false });
    expect(of()).toBeNull();
  });
});

describe('a curve at a glance', () => {
  it('shows a dilution and its stock as one strip, natives first', () => {
    const reversed = { ...curve, levels: curve.levels.map((l) => ({ ...l, sources: [...l.sources].reverse() })) };
    const strips = curveStrips(reversed, known);
    expect(strips.map((s) => s.standardId)).toEqual(['high', 'sur']);
    expect(strips[0]!.cells.map((c) => [c!.standardId, c!.volume])).toEqual([['low', 10], ['low', 100], ['high', 50]]);
    expect(runsOf(strips[0]!.cells, (c) => c!.standardId).map((r) => [r.key, r.at, r.items.length])).toEqual([['low', 0, 2], ['high', 2, 1]]);
  });

  it('keeps them apart when a level has both', () => {
    const both = { ...curve, levels: [{ ...curve.levels[0]!, sources: [{ standard_id: 'low', volume_ul: 10 }, { standard_id: 'high', volume_ul: 10 }] }] };
    expect(curveStrips(both, known).map((s) => s.standardId)).toEqual(['low', 'high']);
  });

  it('keeps the name of a dilution that is alone', () => {
    expect(curveStrips({ ...curve, levels: curve.levels.slice(0, 2) }, known)[0]!.standardId).toBe('low');
  });

  it('lists solvents across the levels, zero where there is none', () => {
    const full = { ...curve, levels: [...curve.levels, level('low', 360)] };
    expect(curveSolvents(full)).toEqual([
      { solvent: 'ISO', volumes: [600, 600, 600, 600] },
      { solvent: 'EA', volumes: [350, 260, 310, 0] },
    ]);
  });

  it('finds the stock of a dilution, and never hangs on a circle', () => {
    expect(stockOf('low', known)).toBe('high');
    expect(stockOf('high', known)).toBe('high');
    expect(['x', 'y']).toContain(stockOf('x', know([standard('x', null, tenth('y')), standard('y', null, tenth('x'))])));
  });
});

describe('correcting a standard', () => {
  it('says which curves change, and how', () => {
    const after = allContents(known.standards.map((s) => (s.id === 'high' ? { ...s, recipe: stock([['a', 8000], ['b', 10000]]) } : s)));
    expect(curveChange(curve, known.contents, after)).toEqual({ before: '1 – 50', after: '0.8 – 40' });
    expect(curveChange(curve, known.contents, known.contents)).toBeNull();
    expect(curvesWith([curve], new Set(['high']))).toEqual([curve]);
    expect(curvesWith([curve], new Set(['other']))).toEqual([]);
  });
});

describe('the exported table', () => {
  it('has the volumes and then the concentrations', () => {
    const names = { codeOf: (id: string) => id, solventName: (c: string) => c, chemicalName: (id: string) => id, roleName: (r: string | null) => r ?? '' };
    const table = curveTable(curve, known, names);
    expect(table[0]).toEqual(['', '', '', '', 'A', 'B', 'C']);
    expect(table).toContainEqual(['Added (µL)', 'low', 'Example low', 'native', 10, 100, 0]);
    expect(table).toContainEqual(['Added (µL)', '', 'EA', 'Solvent', 350, 260, 310]);
    expect(table).toContainEqual(['Concentration (pg/µL)', '', 'b', 'native', 1, 10, 50]);
    expect(table).toHaveLength(1 + 3 + 2 + 3);
  });
});
