/**
 * The form of a calibration curve (no Supabase calls), covered by curveForm.test.ts: text as
 * typed, a row per standard and per solvent with a box for each level. Calculating a curve
 * only fills in the same form.
 */
import { formatAmount, isStandardSource, levelLetter, vialCode, type CalibrationCurve, type CurveLevel, type Standard } from 'core/data';
import { curveSolvents, mainConcentration, roleOrder, stockOf, type CurveVolumes, type Known } from './curve';
import { byNewest, firstVial, isAllEmpty, newKey, parseAmount } from './logic';
import { descendants, kindOf } from './recipe';

export const MOST_LEVELS = 26;

export interface StandardRow {
  key: number;
  standardId: string;
  vial: number;
  /** One text per level; empty means that it was not added. */
  volumes: string[];
}
export interface SolventRow {
  key: number;
  solvent: string;
  volumes: string[];
}
export interface CurveDraft {
  levels: number;
  finalVolume: string;
  standards: StandardRow[];
  solvents: SolventRow[];
}

const tidy = (n: number) => Math.round(n * 1e6) / 1e6;
const blank = (n: number) => Array.from({ length: n }, () => '');
/** "A, C and D" */
const letters = (indexes: number[]) => indexes.map(levelLetter).join(', ').replace(/, (\w)$/, ' and $1');

/** µL in a box: 0 when it is empty or zero, NaN when it is not a volume. */
function volumeIn(text: string | undefined): number {
  const n = parseAmount(text ?? '');
  return n === null ? 0 : n < 0 ? NaN : n;
}

export function emptyCurve(levels = 8, finalVolume = '1000'): CurveDraft {
  return { levels, finalVolume, standards: [], solvents: [] };
}

export function standardRow(standardId: string, vial: number, levels: number, volumes = blank(levels)): StandardRow {
  return { key: newKey(), standardId, vial, volumes };
}

export function solventRow(solvent: string, levels: number, volumes = blank(levels)): SolventRow {
  return { key: newKey(), solvent, volumes };
}

/** Natives first, a dilution right before its stock, whatever order they were added in. */
export function inOrder(rows: StandardRow[], known: Known): StandardRow[] {
  const stocks = [...new Set(rows.map((r) => stockOf(r.standardId, known)))];
  const place = (r: StandardRow) => {
    const standard = known.standard(r.standardId);
    return [
      roleOrder(standard?.standard_role),
      stocks.indexOf(stockOf(r.standardId, known)),
      mainConcentration(known.contents.get(r.standardId))?.value ?? 0,
      r.vial,
    ];
  };
  return rows
    .map((r) => ({ r, at: place(r) }))
    .sort((a, b) => a.at.reduce((found, x, i) => found || x - b.at[i]!, 0))
    .map(({ r }) => r);
}

export function toCurveDraft(curve: CurveVolumes, known: Known): CurveDraft {
  const n = curve.levels.length;
  const standards: StandardRow[] = [];
  const solvents: SolventRow[] = [];
  curve.levels.forEach((level, i) => {
    for (const s of level.sources) {
      const vial = s.vial ?? 1;
      let row = standards.find((r) => r.standardId === s.standard_id && r.vial === vial);
      if (!row) standards.push((row = standardRow(s.standard_id, vial, n)));
      row.volumes[i] = String(s.volume_ul);
    }
    for (const s of level.solvents) {
      let row = solvents.find((r) => r.solvent === s.solvent);
      if (!row) solvents.push((row = solventRow(s.solvent, n)));
      row.volumes[i] = String(s.volume_ul);
    }
  });
  return { levels: n, finalVolume: String(curve.final_volume_ul), standards: inOrder(standards, known), solvents };
}

/** One level more or less, at the end. */
export function resize(draft: CurveDraft, levels: number): CurveDraft {
  const fit = <T extends { volumes: string[] }>(row: T): T => ({
    ...row,
    volumes: Array.from({ length: levels }, (_, i) => row.volumes[i] ?? ''),
  });
  return { ...draft, levels, standards: draft.standards.map(fit), solvents: draft.solvents.map(fit) };
}

/**
 * A number typed in one box. A space after it goes on to the next one: `next` is the box to go
 * to, if any. After the last box there is one more, for another level.
 */
export function typeInto(boxes: string[], at: number, text: string): { boxes: string[]; next: number | null } {
  // One box holds one number, whatever is pasted: "10 20" must never be read as 1020.
  const [number = ''] = text.trim().split(/\s+/);
  const next = number && /\s$/.test(text) ? Math.min(at + 1, MOST_LEVELS - 1) : null;
  const out = next === boxes.length ? [...boxes, ''] : [...boxes];
  out[at] = number;
  return { boxes: out, next };
}

/** µL in each level so far. */
export function totals(draft: CurveDraft): number[] {
  return Array.from({ length: draft.levels }, (_, i) =>
    tidy([...draft.standards, ...draft.solvents].reduce((sum, r) => sum + (volumeIn(r.volumes[i]) || 0), 0)),
  );
}

/** Copies the one volume of a row to the other levels: those in use, or all when nothing else is in yet. */
export function sameEverywhere(draft: CurveDraft, key: number): CurveDraft {
  const rows = [...draft.standards, ...draft.solvents];
  const volume = rows.find((r) => r.key === key)?.volumes.find((v) => v.trim() !== '') ?? '';
  const used = Array.from({ length: draft.levels }, (_, i) => rows.some((r) => r.key !== key && (r.volumes[i] ?? '').trim() !== ''));
  const copy = <T extends { key: number; volumes: string[] }>(row: T): T =>
    row.key === key ? { ...row, volumes: row.volumes.map((v, i) => (used[i] || !used.includes(true) ? volume : v)) } : row;
  return { ...draft, standards: draft.standards.map(copy), solvents: draft.solvents.map(copy) };
}

/** Fills up every level that has something in it with one of the solvents. */
export function fillUp(draft: CurveDraft, key: number): CurveDraft {
  const final = parseAmount(draft.finalVolume) || 0;
  const now = totals(draft);
  return {
    ...draft,
    solvents: draft.solvents.map((r) =>
      r.key !== key
        ? r
        : { ...r, volumes: r.volumes.map((v, i) => (now[i]! > 0 && now[i]! < final ? String(tidy((volumeIn(v) || 0) + final - now[i]!)) : v)) },
    ),
  };
}

export interface ReadCurve {
  /** Ready to save; null while something is missing. */
  curve: CurveVolumes | null;
  /** What can be computed so far, to show while typing. */
  preview: CurveVolumes | null;
  problems: string[];
}

/** Levels at the end that were left empty do not count. */
export function readCurve(draft: CurveDraft, known: Pick<Known, 'standard'>, solventName: (code: string) => string): ReadCurve {
  const problems: string[] = [];
  const final = parseAmount(draft.finalVolume);
  const finalOk = final !== null && Number.isFinite(final) && final > 0;
  if (!finalOk) problems.push('Enter the final volume of each vial.');
  if (!draft.standards.length) problems.push('Add the standards that went in.');

  for (const r of [...draft.standards, ...draft.solvents]) {
    const wrong = r.volumes.flatMap((v, i) => (Number.isFinite(volumeIn(v)) ? [] : [i]));
    if (!wrong.length) continue;
    const standard = 'standardId' in r ? known.standard(r.standardId) : undefined;
    const name = 'solvent' in r ? solventName(r.solvent) : standard ? vialCode(standard, r.vial) : 'a standard';
    problems.push(`Check the volume of ${name} in ${letters(wrong)}: it is not a number.`);
  }

  const levels: CurveLevel[] = Array.from({ length: draft.levels }, (_, i) => ({
    sources: draft.standards.flatMap((r) => {
      const volume = volumeIn(r.volumes[i]);
      const several = (known.standard(r.standardId)?.vials ?? 1) > 1;
      return volume > 0 ? [{ volume_ul: volume, standard_id: r.standardId, ...(several ? { vial: r.vial } : {}) }] : [];
    }),
    solvents: draft.solvents.flatMap((r) => {
      const volume = volumeIn(r.volumes[i]);
      return volume > 0 ? [{ solvent: r.solvent, volume_ul: volume }] : [];
    }),
  }));
  const preview = finalOk ? { final_volume_ul: final, levels } : null;
  const used = levels.findLastIndex((l) => l.sources.length + l.solvents.length > 0) + 1;
  const kept = levels.slice(0, used);

  if (draft.standards.length && !problems.length) {
    const sum = totals(draft);
    const where = (test: (l: CurveLevel, i: number) => boolean) => kept.flatMap((l, i) => (test(l, i) ? [i] : []));
    const nothing = where((l) => l.sources.length === 0);
    if (!used) problems.push('Enter how many µL went into each vial.');
    if (nothing.length) problems.push(`No standard is entered in ${letters(nothing)}.`);
    // As much room for rounding as the database gives.
    const off = where((l, i) => l.sources.length > 0 && Math.abs(sum[i]! - final!) > final! * 0.0001);
    if (off.length) problems.push(`The volumes in ${letters(off)} do not add up to ${formatAmount(final!)} µL.`);
  }
  return { curve: problems.length || !preview ? null : { ...preview, levels: kept }, preview, problems };
}

// ---------------------------------------------------------------------------
// Calculating a curve
// ---------------------------------------------------------------------------

export interface Wish {
  /** pg/µL of the natives in each level, as typed. */
  targets: string[];
  finalVolume: string;
  /** Native standards, by key; their dilutions are found from them. */
  natives: string[];
  /** Standards that are the same in every level, with their pg/µL there. */
  others: { standardId: string; concentration: string }[];
  /** Fills up every level. */
  solvent: string;
}

/** An empty one, of the size of the last curve and filled up with the same solvent. */
export function firstWish(last: CurveVolumes | undefined): Wish {
  return {
    targets: blank(last?.levels.length ?? 8),
    finalVolume: String(last?.final_volume_ul ?? 1000),
    natives: [],
    others: [],
    solvent: last ? mainSolvent(last) : '',
  };
}

/** The solvent there is most of. */
function mainSolvent(curve: CurveVolumes): string {
  const all = curveSolvents(curve).map(({ solvent, volumes }) => ({ solvent, sum: volumes.reduce((a, b) => a + b, 0) }));
  return all.sort((a, b) => b.sum - a.sum)[0]?.solvent ?? '';
}

/** A dilution is used until it would take more than this share of the vial. */
const MOST_OF_VIAL = 0.2;
/** Less than this is hard to pipette, in µL. */
const LEAST_VOLUME = 1;

/** To the last digit of a pipette. */
function pipette(volume: number): number {
  if (volume < 1) return Number(volume.toPrecision(2));
  return volume < 10 ? Math.round(volume * 100) / 100 : Math.round(volume * 10) / 10;
}

/** Has something left, and its concentration is known. */
export function isUsable(standard: Standard, known: Pick<Known, 'contents'>): boolean {
  return !isAllEmpty(standard) && mainConcentration(known.contents.get(standard.id)) !== null;
}

/**
 * Native standards to choose from when calculating. A dilution is left out while its stock can
 * be used, because it comes with it.
 */
export function nativeChoices(known: Known): Standard[] {
  const natives = known.standards.filter((s) => s.standard_role === 'native' && isUsable(s, known));
  const ids = new Set(natives.map((s) => s.id));
  return natives.filter((s) => {
    const from = kindOf(s.recipe) === 'dilution' ? s.recipe!.sources[0]! : null;
    return !(from && isStandardSource(from) && ids.has(from.standard_id));
  });
}

/** Which of the three kinds a full curve needs cannot be found in the register. */
export function missingRoles(known: Known): string[] {
  return ['native', 'surrogate', 'injection'].filter((role) => !known.standards.some((s) => s.standard_role === role && isUsable(s, known)));
}

/** A standard and the dilutions of it that can be used, weakest first; the newest of each strength. */
export function withDilutions(id: string, known: Known): { standard: Standard; strength: number }[] {
  const chain = new Set([id]);
  const all = [known.standard(id)!, ...descendants(known.standards, id).filter((s) => kindOf(s.recipe) === 'dilution')];
  const found: { standard: Standard; strength: number }[] = [];
  for (const standard of all) {
    const from = standard.recipe?.sources[0];
    if (standard.id !== id && !(from && isStandardSource(from) && chain.has(from.standard_id))) continue;
    chain.add(standard.id);
    const strength = mainConcentration(known.contents.get(standard.id))?.value;
    if (!strength || isAllEmpty(standard)) continue;
    const same = found.findIndex((x) => Math.abs(x.strength - strength) < strength * 0.01);
    if (same < 0) found.push({ standard, strength });
    else if (byNewest(standard, found[same]!.standard) < 0) found[same] = { standard, strength };
  }
  return found.sort((a, b) => a.strength - b.strength);
}

/** pg/µL this standard had in the last curve with it, to start from. */
export function usualConcentration(id: string, curves: CalibrationCurve[], known: Known): string {
  const strength = mainConcentration(known.contents.get(id))?.value;
  // `curves` come newest first.
  for (const curve of curves) {
    const volume = curve.levels[0]?.sources.find((s) => s.standard_id === id)?.volume_ul;
    if (strength && volume) return String(Number(((volume * strength) / curve.final_volume_ul).toPrecision(4)));
  }
  return '';
}

export interface Suggestion {
  /** The form, filled in; null while something is missing or does not fit. */
  draft: CurveDraft | null;
  problems: string[];
  /** Worth knowing, but no reason to stop. */
  notes: string[];
}

/** Works out the volumes of a curve. Levels at the end that were left empty do not count. */
export function suggestCurve(wish: Wish, known: Known): Suggestion {
  const problems: string[] = [];
  const notes: string[] = [];
  const last = wish.targets.findLastIndex((t) => t.trim() !== '');
  const targets = wish.targets.slice(0, last + 1).map(parseAmount);
  const final = parseAmount(wish.finalVolume);
  const positive = (n: number | null): n is number => n !== null && Number.isFinite(n) && n > 0;

  const wrong = targets.flatMap((t, i) => (positive(t) ? [] : [i]));
  if (!targets.length) problems.push('Enter the concentrations you want.');
  if (wrong.length) problems.push(`Enter the concentration of ${letters(wrong)}.`);
  if (!positive(final)) problems.push('Enter the final volume of each vial.');
  if (!wish.natives.length) problems.push('Choose at least one native standard.');
  for (const o of wish.others) {
    if (!positive(parseAmount(o.concentration))) problems.push(`Enter the concentration of ${known.standard(o.standardId)?.code} in every level.`);
  }
  if (!wish.solvent) problems.push('Choose the solvent it is filled up with.');
  if (problems.length || !positive(final)) return { draft: null, problems, notes };

  const n = targets.length;
  const wanted = targets as number[];
  const natives = wish.natives.map((id) => withDilutions(id, known));
  // How many steps from the stock each level can stay. When one native has to change to a
  // stronger bottle, all do, so that people change bottles once, between two vials.
  const steps = wanted.map((target) => {
    const changed = natives.flatMap((options) => {
      const at = options.findIndex((o) => (target * final) / o.strength <= final * MOST_OF_VIAL);
      return at === 0 || options.length === 1 ? [] : [at < 0 ? 0 : options.length - 1 - at];
    });
    return Math.min(...changed, Infinity);
  });

  const rows: StandardRow[] = [];
  const put = (standard: Standard, level: number, volume: number) => {
    const vial = firstVial(standard);
    let row = rows.find((r) => r.standardId === standard.id && r.vial === vial);
    if (!row) rows.push((row = standardRow(standard.id, vial, n)));
    row.volumes[level] = String(pipette(volume));
  };
  for (const options of natives) {
    wanted.forEach((target, i) => {
      const { standard, strength } = options[Math.max(0, options.length - 1 - steps[i]!)]!;
      put(standard, i, (target * final) / strength);
    });
  }
  for (const o of wish.others) {
    const standard = known.standard(o.standardId)!;
    const strength = mainConcentration(known.contents.get(standard.id))!.value;
    wanted.forEach((_, i) => put(standard, i, (parseAmount(o.concentration)! * final) / strength));
  }

  const draft: CurveDraft = { levels: n, finalVolume: wish.finalVolume, standards: inOrder(rows, known), solvents: [solventRow(wish.solvent, n)] };
  const over = totals(draft).flatMap((t, i) => (t > final ? [`${levelLetter(i)} (${formatAmount(t, 4)} µL)`] : []));
  if (over.length) {
    return { draft: null, problems: [`Too much would go into ${over.join(', ')}. Use stronger standards, or lower concentrations.`], notes };
  }
  for (const r of rows) {
    const small = r.volumes.flatMap((v, i) => (v !== '' && Number(v) < LEAST_VOLUME ? [i] : []));
    if (small.length) {
      const code = vialCode(known.standard(r.standardId)!, r.vial);
      notes.push(`Less than ${LEAST_VOLUME} µL of ${code} goes into ${letters(small)}. A dilution of it would be easier to pipette.`);
    }
  }
  return { draft: fillUp(draft, draft.solvents[0]!.key), problems, notes };
}
