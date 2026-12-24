import { describe, expect, it } from 'vitest';
import type { Recipe, Standard } from 'core/data';
import { allContents, concentrationRange, descendants, dilutionFactor, kindOf, madeFrom, mixContent } from './recipe';

// Made-up values.
const bottle = (chemical_id: string, concentration_pg_ul: number, volume_ul: number, solvent: string | null = 'MeOH') => ({
  volume_ul,
  solvent,
  chemicals: [{ chemical_id, concentration_pg_ul }],
});
const mix: Recipe = {
  final_volume_ul: 5000,
  sources: [bottle('A', 100000, 100), bottle('B', 50000, 100)],
  solvents: [
    { solvent: 'ISO', volume_ul: 3800 },
    { solvent: 'EA', volume_ul: 1000 },
  ],
};
const dilution = (standard_id: string, volume_ul: number, final_volume_ul: number): Recipe => ({
  final_volume_ul,
  sources: [{ standard_id, volume_ul }],
  solvents: [{ solvent: 'ISO', volume_ul: final_volume_ul - volume_ul }],
});
const register = (recipes: Record<string, Recipe | null>) =>
  Object.entries(recipes).map(([id, recipe]) => ({ id, recipe }) as Pick<Standard, 'id' | 'recipe'>);
const sum = (m: Map<string, number>) => [...m.values()].reduce((a, b) => a + b, 0);

describe('concentrations', () => {
  it('dilutes each bottle into the final volume', () => {
    const { chemicals, solvents } = mixContent(mix, () => null);
    expect(chemicals.get('A')).toBeCloseTo(2000, 9);
    expect(chemicals.get('B')).toBeCloseTo(1000, 9);
    expect(solvents.get('MeOH')).toBeCloseTo(0.04, 12);
    expect(solvents.get('EA')).toBeCloseTo(0.2, 12);
    expect(sum(solvents)).toBeCloseTo(1, 12);
  });

  it('adds up a chemical that comes from more than one place', () => {
    const recipe: Recipe = { ...mix, sources: [bottle('A', 1000, 100), bottle('A', 3000, 100)] };
    expect(mixContent(recipe, () => null).chemicals.get('A')).toBeCloseTo(80, 9);
  });

  it('counts the volume of a bottle once, however many chemicals it holds', () => {
    const recipe: Recipe = {
      final_volume_ul: 1000,
      sources: [
        {
          volume_ul: 100,
          chemicals: [
            { chemical_id: 'A', concentration_pg_ul: 1000 },
            { chemical_id: 'B', concentration_pg_ul: 2000 },
          ],
        },
      ],
      solvents: [{ solvent: 'ISO', volume_ul: 900 }],
    };
    const { chemicals, solvents } = mixContent(recipe, () => null);
    expect([chemicals.get('A'), chemicals.get('B')]).toEqual([100, 200]);
    expect(solvents.get('')).toBeCloseTo(0.1, 12);
  });

  it('follows a dilution of a dilution, in any order of the list', () => {
    const all = allContents(register({ third: dilution('second', 100, 1000), second: dilution('first', 1000, 10000), first: mix }));
    expect(all.get('second')!.chemicals.get('A')).toBeCloseTo(200, 9);
    expect(all.get('third')!.chemicals.get('A')).toBeCloseTo(20, 9);
    expect(all.get('third')!.solvents.get('MeOH')).toBeCloseTo(0.0004, 12);
    expect(sum(all.get('third')!.solvents)).toBeCloseTo(1, 12);
  });

  it('changes everything made from a corrected standard', () => {
    const corrected: Recipe = { ...mix, sources: [bottle('A', 80000, 100), mix.sources[1]!] };
    const all = allContents(register({ first: corrected, second: dilution('first', 1000, 10000) }));
    expect(all.get('second')!.chemicals.get('A')).toBeCloseTo(160, 9);
  });

  it('says which standards have no recipe yet', () => {
    const both: Recipe = {
      final_volume_ul: 1000,
      sources: [{ standard_id: 'old', volume_ul: 100 }, { standard_id: 'first', volume_ul: 100 }],
      solvents: [{ solvent: 'ISO', volume_ul: 800 }],
    };
    const all = allContents(register({ old: null, first: mix, both, next: dilution('both', 100, 200) }));
    expect(all.has('old')).toBe(false);
    expect(all.get('next')!.unknown).toEqual(['old']);
    expect(all.get('next')!.chemicals.get('A')).toBeCloseTo(100, 9);
  });

  it('never hangs on a circle', () => {
    expect(allContents(register({ a: dilution('b', 1, 2), b: dilution('a', 1, 2) })).size).toBe(2);
  });
});

describe('relations between standards', () => {
  const all = register({ first: mix, second: dilution('first', 1, 10), third: dilution('second', 1, 10), other: mix });
  it('finds what was made from a standard', () => {
    expect(madeFrom(all, 'first').map((s) => s.id)).toEqual(['second']);
    expect(descendants(all, 'first').map((s) => s.id)).toEqual(['second', 'third']);
    expect(descendants(all, 'other')).toEqual([]);
  });
  it('tells mixes from dilutions', () => {
    expect(kindOf(mix)).toBe('mix');
    expect(kindOf(dilution('first', 1, 10))).toBe('dilution');
    expect(kindOf(null)).toBeNull();
    expect(dilutionFactor(dilution('first', 50, 1000))).toBe(20);
  });
  it('gives the range of concentrations', () => {
    expect(concentrationRange(mixContent(mix, () => null))).toEqual([1000, 2000]);
    expect(concentrationRange(undefined)).toBeNull();
  });
});
