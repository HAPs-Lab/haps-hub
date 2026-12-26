import { describe, expect, it } from 'vitest';
import type { CalibrationCurve, Recipe, Standard } from 'core/data';
import type { Known } from './curve';
import {
  emptyCurve,
  fillUp,
  firstWish,
  missingRoles,
  nativeChoices,
  readCurve,
  resize,
  sameEverywhere,
  solventRow,
  standardRow,
  suggestCurve,
  toCurveDraft,
  totals,
  typeInto,
  usualConcentration,
  withDilutions,
  type CurveDraft,
  type Wish,
} from './curveForm';
import { allContents } from './recipe';

// Made-up values.
const stock = (chemical_id: string, pg_ul: number): Recipe => ({
  final_volume_ul: 1000,
  sources: [{ volume_ul: 100, chemicals: [{ chemical_id, concentration_pg_ul: pg_ul * 10 }] }],
  solvents: [{ solvent: 'ISO', volume_ul: 900 }],
});
const dilution = (standard_id: string, factor: number): Recipe => ({
  final_volume_ul: 1000,
  sources: [{ standard_id, volume_ul: 1000 / factor }],
  solvents: [{ solvent: 'ISO', volume_ul: 1000 - 1000 / factor }],
});
const standard = (id: string, number: number, standard_role: string | null, recipe: Recipe | null, more: Partial<Standard> = {}) =>
  ({ id, code: id.toUpperCase(), name: id, number, standard_role, vials: 1, empty_vials: [], recipe, ...more }) as Standard;
const know = (standards: Standard[]): Known => ({ standards, standard: (id) => standards.find((s) => s.id === id), contents: allContents(standards) });

const known = know([
  standard('one', 1, 'native', stock('a', 1000)),
  standard('one10', 2, 'native', dilution('one', 10), { vials: 2, empty_vials: [1] }),
  standard('two', 3, 'native', stock('b', 2000)),
  standard('two10', 4, 'native', dilution('two', 10)),
  standard('sur', 5, 'surrogate', stock('s', 500)),
  standard('inj', 6, 'injection', stock('i', 250)),
  standard('old', 7, 'native', null),
]);
const name = (code: string) => (code === 'ISO' ? 'Iso-octane' : code);
const rowOf = (draft: CurveDraft, id: string) => draft.standards.find((r) => r.standardId === id)?.volumes;

describe('typing volumes', () => {
  it('goes on to the next box with a space', () => {
    expect(typeInto(['', '', ''], 0, '10')).toEqual({ boxes: ['10', '', ''], next: null });
    expect(typeInto(['', '', ''], 0, '10 ')).toEqual({ boxes: ['10', '', ''], next: 1 });
    expect(typeInto(['1', '2'], 1, '20 ')).toEqual({ boxes: ['1', '20', ''], next: 2 });
    expect(typeInto(Array(26).fill(''), 25, '1 ').boxes).toHaveLength(26);
    expect(typeInto(['1', '2'], 0, '')).toEqual({ boxes: ['', '2'], next: null });
    expect(typeInto(['1', '2'], 0, ' ')).toEqual({ boxes: ['', '2'], next: null });
  });

  it('keeps one number per box, whatever is pasted', () => {
    expect(typeInto(['', '', ''], 0, '10\t20\t30')).toEqual({ boxes: ['10', '', ''], next: null });
  });

  it('fills up only the levels that have something', () => {
    const solvent = solventRow('ISO', 3, ['', '900', '']);
    const draft = { ...emptyCurve(3), standards: [standardRow('one', 1, 3, ['10.1', '50', ''])], solvents: [solvent] };
    const full = fillUp(draft, solvent.key);
    expect(full.solvents[0]!.volumes).toEqual(['989.9', '950', '']);
    expect(totals(full)).toEqual([1000, 1000, 0]);
  });

  it('copies a volume to the levels in use', () => {
    const row = standardRow('sur', 1, 3, ['40', '', '']);
    expect(sameEverywhere({ ...emptyCurve(3), standards: [row] }, row.key).standards[0]!.volumes).toEqual(['40', '40', '40']);
    const draft = { ...emptyCurve(3), standards: [standardRow('one', 1, 3, ['1', '2', '']), row] };
    expect(sameEverywhere(draft, row.key).standards[1]!.volumes).toEqual(['40', '40', '']);
  });

  it('adds and takes away levels at the end', () => {
    const draft = { ...emptyCurve(2), standards: [standardRow('one', 1, 2, ['1', '2'])] };
    expect(resize(draft, 3).standards[0]!.volumes).toEqual(['1', '2', '']);
    expect(resize(draft, 1).standards[0]!.volumes).toEqual(['1']);
  });
});

describe('reading the form of a curve', () => {
  const draft: CurveDraft = {
    levels: 4,
    finalVolume: '1,000',
    standards: [standardRow('one10', 2, 4, ['10', '100', '0', '']), standardRow('one', 1, 4, ['', '', '50', ''])],
    solvents: [solventRow('ISO', 4, ['990', '900', '950', ''])],
  };

  it('leaves out empty boxes, zeros and empty levels at the end', () => {
    const { curve, problems } = readCurve(draft, known, name);
    expect(problems).toEqual([]);
    expect(curve).toEqual({
      final_volume_ul: 1000,
      levels: [
        { sources: [{ standard_id: 'one10', vial: 2, volume_ul: 10 }], solvents: [{ solvent: 'ISO', volume_ul: 990 }] },
        { sources: [{ standard_id: 'one10', vial: 2, volume_ul: 100 }], solvents: [{ solvent: 'ISO', volume_ul: 900 }] },
        { sources: [{ standard_id: 'one', volume_ul: 50 }], solvents: [{ solvent: 'ISO', volume_ul: 950 }] },
      ],
    });
    expect(readCurve(toCurveDraft(curve!, known), known, name).curve).toEqual(curve);
  });

  it('says what is missing, level by level', () => {
    const wrong = { ...draft, solvents: [solventRow('ISO', 4, ['990', '9oo', '950', ''])] };
    expect(readCurve(wrong, known, name).problems).toEqual(['Check the volume of Iso-octane in B: it is not a number.']);
    const off = { ...draft, solvents: [solventRow('ISO', 4, ['990', '800', '900', '1000'])] };
    expect(readCurve(off, known, name).problems).toEqual(['No standard is entered in D.', 'The volumes in B and C do not add up to 1,000 µL.']);
    expect(readCurve(emptyCurve(3, ''), known, name).problems).toEqual(['Enter the final volume of each vial.', 'Add the standards that went in.']);
    expect(readCurve({ ...emptyCurve(2), standards: [standardRow('one', 1, 2)] }, known, name).problems).toEqual(['Enter how many µL went into each vial.']);
    expect(readCurve({ ...draft, standards: [standardRow('one', 1, 4, ['-5', '', '', ''])] }, known, name).problems[0]).toContain('ONE in A');
  });

  it('puts natives first and a dilution before its stock', () => {
    const sources = ['sur', 'two', 'one', 'two10'].map((standard_id) => ({ standard_id, volume_ul: 250 }));
    expect(toCurveDraft({ final_volume_ul: 1000, levels: [{ sources, solvents: [] }] }, known).standards.map((r) => r.standardId)).toEqual(['two10', 'two', 'one', 'sur']);
  });
});

describe('calculating a curve', () => {
  const wish: Wish = {
    targets: ['1', '10', '20', '50', ''],
    finalVolume: '1000',
    natives: ['one', 'two'],
    others: [{ standardId: 'sur', concentration: '20' }, { standardId: 'inj', concentration: '5' }],
    solvent: 'ISO',
  };

  it('uses the dilutions for the low levels and changes to the stocks at the same level', () => {
    const { draft, problems, notes } = suggestCurve(wish, known);
    expect([problems, notes]).toEqual([[], []]);
    expect(draft!.levels).toBe(4);
    // 50 pg/µL would take 500 µL of one dilution, so both change, although the other fits a little longer.
    expect(rowOf(draft!, 'one10')).toEqual(['10', '100', '200', '']);
    expect(rowOf(draft!, 'one')).toEqual(['', '', '', '50']);
    expect(rowOf(draft!, 'two10')).toEqual(['5', '50', '100', '']);
    expect(rowOf(draft!, 'two')).toEqual(['', '', '', '25']);
    expect(rowOf(draft!, 'sur')).toEqual(['40', '40', '40', '40']);
    expect(draft!.solvents[0]!.volumes).toEqual(['925', '790', '640', '865']);
    expect(readCurve(draft!, known, name).problems).toEqual([]);
    expect(draft!.standards.find((r) => r.standardId === 'one10')!.vial).toBe(2);
  });

  it('uses a further dilution of one native although the others have none', () => {
    const more = know([...known.standards, standard('one100', 8, 'native', dilution('one10', 10))]);
    const { draft } = suggestCurve({ ...wish, targets: ['1', '10', '50'], others: [] }, more);
    expect(rowOf(draft!, 'one100')).toEqual(['100', '', '']);
    expect(rowOf(draft!, 'one10')).toEqual(['', '100', '']);
    expect(rowOf(draft!, 'one')).toEqual(['', '', '50']);
    expect(rowOf(draft!, 'two10')).toEqual(['5', '50', '']);
  });

  it('starts like the last curve: its size and its main solvent', () => {
    const solvents = [{ solvent: 'EA', volume_ul: 200 }, { solvent: 'ISO', volume_ul: 700 }];
    expect(firstWish({ final_volume_ul: 900, levels: [{ sources: [], solvents }, { sources: [], solvents }] })).toMatchObject({
      targets: ['', ''],
      finalVolume: '900',
      solvent: 'ISO',
    });
    expect(firstWish(undefined)).toMatchObject({ finalVolume: '1000', solvent: '' });
  });

  it('says what is missing', () => {
    expect(suggestCurve({ ...wish, targets: ['', ''], natives: [], solvent: '' }, known).problems).toEqual([
      'Enter the concentrations you want.',
      'Choose at least one native standard.',
      'Choose the solvent it is filled up with.',
    ]);
    expect(suggestCurve({ ...wish, targets: ['1', '', 'x', '4'] }, known).problems).toEqual(['Enter the concentration of B and C.']);
    expect(suggestCurve({ ...wish, others: [{ standardId: 'sur', concentration: '' }] }, known).problems).toEqual(['Enter the concentration of SUR in every level.']);
  });

  it('says when a level does not fit, or is hard to pipette', () => {
    const high = suggestCurve({ ...wish, targets: ['10', '900'] }, known);
    expect(high.draft).toBeNull();
    expect(high.problems[0]).toContain('B (1,410 µL)');
    const low = suggestCurve({ ...wish, targets: ['0.05', '1'] }, known);
    expect(low.notes).toEqual([
      'Less than 1 µL of ONE10b goes into A. A dilution of it would be easier to pipette.',
      'Less than 1 µL of TWO10 goes into A. A dilution of it would be easier to pipette.',
    ]);
    expect(readCurve(low.draft!, known, name).problems).toEqual([]);
  });

  it('offers stocks, and dilutions only when their stock is gone', () => {
    expect(nativeChoices(known).map((s) => s.id)).toEqual(['one', 'two']);
    const gone = know(known.standards.map((s) => (s.id === 'one' ? { ...s, empty_vials: [1] } : s)));
    expect(nativeChoices(gone).map((s) => s.id)).toEqual(['one10', 'two']);
  });

  it('takes the newest dilution of each strength that is not empty', () => {
    const many = know([
      ...known.standards,
      standard('new10', 8, 'native', dilution('one', 10)),
      standard('newest10', 9, 'native', dilution('one', 10), { empty_vials: [1] }),
      standard('one100', 10, 'native', dilution('new10', 10)),
      standard('mixed', 11, 'native', { final_volume_ul: 10, sources: [{ standard_id: 'one', volume_ul: 5 }, { standard_id: 'two', volume_ul: 5 }], solvents: [] }),
    ]);
    expect(withDilutions('one', many).map((o) => [o.standard.id, Math.round(o.strength)])).toEqual([['one100', 10], ['new10', 100], ['one', 1000]]);
  });

  it('knows which kinds of standard are missing', () => {
    expect(missingRoles(known)).toEqual([]);
    expect(missingRoles(know(known.standards.map((s) => (s.id === 'inj' ? { ...s, empty_vials: [1] } : s))))).toEqual(['injection']);
    expect(missingRoles(know([]))).toEqual(['native', 'surrogate', 'injection']);
  });

  it('starts from the concentration of the last curve', () => {
    const curve = { final_volume_ul: 1000, levels: [{ sources: [{ standard_id: 'sur', volume_ul: 50 }], solvents: [] }] } as unknown as CalibrationCurve;
    expect(usualConcentration('sur', [curve], known)).toBe('25');
    expect(usualConcentration('inj', [curve], known)).toBe('');
  });
});
