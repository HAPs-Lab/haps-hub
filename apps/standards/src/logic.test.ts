import { describe, expect, it } from 'vitest';
import type { Recipe } from 'core/data';
import {
  byConcentration,
  byNewest,
  dilutionName,
  emptyRecipe,
  emptyStandard,
  isCas,
  likeBottles,
  matches,
  newBottles,
  nextNumber,
  parseAmount,
  rangeText,
  readRecipe,
  recipeSummary,
  standardError,
  toDraft,
  vendorsOf,
} from './logic';

// Made-up values.
const nameOf = (id: string) => `Example ${id.toUpperCase()}`;
const standards = [
  { id: 's1', code: 'AB301', vials: 3, empty_vials: [1] },
  { id: 's2', code: 'AB302', vials: 1, empty_vials: [] },
];

describe('parseAmount', () => {
  it('reads thousands and decimals as people type them', () => {
    expect(['10,000', '10 000', '1,234,567.5', '0.5', '0,5', '12,5', '200'].map(parseAmount)).toEqual([10000, 10000, 1234567.5, 0.5, 0.5, 12.5, 200]);
    expect(parseAmount('0,125')).toBe(0.125);
    expect(parseAmount(' ')).toBeNull();
    expect(parseAmount('ten')).toBeNaN();
  });
});

describe('codes and names', () => {
  it('offers the number after the highest', () => {
    expect(nextNumber([{ number: 259 }, { number: null }, { number: 12 }])).toBe(260);
    expect(nextNumber([{ number: null }])).toBeNull();
  });
  it('sorts the newest first and odd codes last', () => {
    const codes = [
      { number: null, code: 'X10' },
      { number: 2, code: 'AB2' },
      { number: null, code: 'X9' },
      { number: 10, code: 'CD10' },
    ];
    expect(codes.sort(byNewest).map((s) => s.code)).toEqual(['CD10', 'AB2', 'X9', 'X10']);
  });
  it('names dilutions, also of dilutions', () => {
    expect(dilutionName('Example mix', 10)).toBe('Example mix 1:10');
    expect(dilutionName('Example mix 1:10', 5)).toBe('Example mix 1:50');
  });
  it('checks CAS numbers', () => {
    expect(isCas('50-00-0')).toBe(true);
    expect(isCas('7732-18-5')).toBe(true);
    expect(isCas('7732-18-4')).toBe(false);
    expect(isCas('7732185')).toBe(false);
  });
  it('finds every word, whatever the accents and capitals', () => {
    expect(matches('mix ab30', ['AB301', 'Éxample Mix', null])).toBe(true);
    expect(matches('mix cd', ['AB301', 'Example mix'])).toBe(false);
  });
  it('writes concentrations', () => {
    expect(rangeText([1000, 1000.0000001])).toBe('1,000');
    expect(rangeText([0.5, 2000])).toBe('0.5 – 2,000');
  });
});

const bottle = (id: string, concentration: string, volume: string) => ({
  key: 1,
  kind: 'bottle' as const,
  volume,
  vendor: '',
  catalogue: '',
  solvent: 'MeOH',
  chemicals: [{ id, concentration }],
});

describe('reading at a glance', () => {
  it('puts chemicals with the same concentration together', () => {
    const chemicals = new Map([['a', 200], ['b', 1000], ['c', 200.0000001]]);
    expect(byConcentration({ chemicals }).map((g) => [g.value, g.ids.join()])).toEqual([[1000, 'b'], [200, 'a,c']]);
  });
  it('puts bottles that went in the same way together', () => {
    const b = (id: string, volume_ul: number, more: string[] = []) => ({
      volume_ul,
      solvent: 'MeOH',
      chemicals: [id, ...more].map((chemical_id) => ({ chemical_id, concentration_pg_ul: 1000 })),
    });
    const groups = likeBottles([b('a', 100), b('b', 200), b('c', 100), b('d', 100, ['e'])]);
    expect(groups.map((g) => g.map((x) => x.chemicals[0]!.chemical_id).join())).toEqual(['a,c', 'b', 'd']);
  });
});

describe('adding chemicals to a recipe', () => {
  const recipe: Recipe = {
    final_volume_ul: 1000,
    sources: [{ volume_ul: 100, vendor: 'Vendor X', catalogue_code: 'X-1', solvent: 'MeOH', chemicals: [{ chemical_id: 'a', concentration_pg_ul: 50000 }] }],
    solvents: [{ solvent: 'ISO', volume_ul: 900 }],
  };
  const before = [{ number: 5, code: 'AB5', recipe }];
  it('starts from the last bottle of the same chemical', () => {
    const [a, b] = newBottles(['a', 'b'], { together: false, concentration: '', volume: '200', vendor: '', solvent: '', standards: before });
    expect(a).toMatchObject({ vendor: 'Vendor X', catalogue: 'X-1', solvent: 'MeOH', volume: '200', chemicals: [{ id: 'a', concentration: '50000' }] });
    expect(b).toMatchObject({ vendor: '', volume: '200', chemicals: [{ id: 'b', concentration: '' }] });
  });
  it('keeps the last code only for the same vendor', () => {
    const from = (vendor: string) => newBottles(['a'], { together: false, concentration: '', volume: '', vendor, solvent: 'ISO', standards: before })[0];
    expect(from('Vendor X')).toMatchObject({ vendor: 'Vendor X', catalogue: 'X-1', solvent: 'ISO' });
    expect(from('Vendor Y')).toMatchObject({ vendor: 'Vendor Y', catalogue: '' });
    expect(vendorsOf(before)).toEqual(['Vendor X']);
  });
  it('can put several in one bottle, with one volume', () => {
    const made = newBottles(['a', 'b'], { together: true, concentration: '10', volume: '5', vendor: '', solvent: '', standards: before });
    expect(made).toHaveLength(1);
    expect(made[0]).toMatchObject({ vendor: '', volume: '5', chemicals: [{ id: 'a', concentration: '10' }, { id: 'b', concentration: '10' }] });
  });
});

describe('the form of a recipe', () => {
  it('fills up with the first solvent', () => {
    const draft = emptyRecipe([bottle('a', '50,000', '200')], 'ISO');
    draft.finalVolume = '10,000';
    draft.solvents.push({ key: 9, solvent: 'EA', volume: '800' });
    const { recipe, fill, problems } = readRecipe(draft, standards, nameOf);
    expect(problems).toEqual([]);
    expect(fill).toBe(9000);
    expect(recipe).toEqual({
      final_volume_ul: 10000,
      sources: [
        { volume_ul: 200, vendor: null, catalogue_code: null, solvent: 'MeOH', chemicals: [{ chemical_id: 'a', concentration_pg_ul: 50000 }] },
      ],
      solvents: [
        { solvent: 'ISO', volume_ul: 9000 },
        { solvent: 'EA', volume_ul: 800 },
      ],
    });
  });

  it('comes back the same after saving', () => {
    const recipe: Recipe = {
      final_volume_ul: 1000,
      sources: [
        { volume_ul: 100, standard_id: 's1', vial: 2 },
        { volume_ul: 50.5, vendor: 'Vendor X', catalogue_code: 'X-1', solvent: null, chemicals: [{ chemical_id: 'b', concentration_pg_ul: 0.25 }] },
      ],
      solvents: [
        { solvent: 'ISO', volume_ul: 749.5 },
        { solvent: 'EA', volume_ul: 100 },
      ],
    };
    expect(readRecipe(toDraft(recipe), standards, nameOf).recipe).toEqual(recipe);
  });

  it('needs no solvent when nothing is left to fill', () => {
    const draft = emptyRecipe([{ ...emptyStandard(standards[1]), volume: '500' }]);
    draft.finalVolume = '500';
    expect(readRecipe(draft, standards, nameOf).recipe).toEqual({
      final_volume_ul: 500,
      sources: [{ volume_ul: 500, standard_id: 's2' }],
      solvents: [],
    });
  });

  it('avoids rounding errors in the solvent', () => {
    const draft = emptyRecipe([bottle('a', '1', '0.1')], 'ISO');
    draft.sources.push(bottle('b', '1', '0.2'));
    draft.finalVolume = '1';
    expect(readRecipe(draft, standards, nameOf).fill).toBe(0.7);
  });

  it('starts with a vial that is not empty', () => {
    expect(emptyStandard(standards[0]).vial).toBe(2);
  });

  it('says what is missing, and computes what it can', () => {
    const draft = emptyRecipe([bottle('a', '100', '10')], 'ISO');
    draft.sources.push(bottle('z', '100', ''), bottle('b', '', '10'));
    draft.sources.push(bottle('c', '100', '10'));
    draft.finalVolume = '100';
    const { recipe, preview, problems } = readRecipe(draft, standards, nameOf);
    expect(recipe).toBeNull();
    expect(problems).toEqual(['Enter how many µL of Example Z go in.', 'Enter the concentration of Example B in the bottle.']);
    expect(preview!.sources).toHaveLength(3);
    draft.finalVolume = '20';
    const over = readRecipe(draft, standards, nameOf);
    expect(over.problems.at(-1)).toContain('adds up to 30 µL');
    expect(over.preview).toBeNull();
  });
});

describe('recipeSummary', () => {
  it('describes dilutions by their factor', () => {
    const recipe: Recipe = { final_volume_ul: 1000, sources: [{ volume_ul: 100, standard_id: 's1', vial: 2 }], solvents: [] };
    expect(recipeSummary(recipe, (id, v) => `${id}-${v}`)).toBe('1:10 of s1-2');
    expect(recipeSummary(null, () => '')).toBe('Recipe not entered yet');
  });
});

describe('standardError', () => {
  it('says where something is used', () => {
    expect(standardError({ code: '23503', message: 'It is used in the recipe of AB301, AB302.' })).toBe('It is used in the recipe of AB301, AB302.');
    expect(standardError({ code: '23503', message: 'It is used in the calibration curve Mix 1.5 (2026-01-02).' })).toBe('It is used in the calibration curve Mix 1.5 (2026-01-02).');
    expect(standardError({ code: '23505', message: 'duplicate key value violates unique constraint "calibration_curves_name_key"' })).toContain('this name on this day');
    expect(standardError({ code: '23505', message: 'duplicate key value violates unique constraint "standards_number_key"' })).toContain('already taken');
  });
});
