/**
 * Calibration curves, read from what is stored (no Supabase calls), covered by
 * curve.test.ts. A level is a recipe like any other, so its concentrations come from
 * recipe.ts and are never stored.
 */
import { isStandardSource, levelLetter, type CalibrationCurve, type Recipe, type Standard } from 'core/data';
import { byConcentration, isDifferent, rangeText } from './logic';
import { concentrationRange, kindOf, mixContent, type Content, type Contents } from './recipe';

/** The part of the register that curves need. */
export interface Known {
  standards: Standard[];
  standard: (id: string) => Standard | undefined;
  contents: Contents;
}

export type CurveVolumes = Pick<CalibrationCurve, 'final_volume_ul' | 'levels'>;

/** One level as a recipe. */
export function levelRecipe(curve: CurveVolumes, index: number): Recipe {
  return { final_volume_ul: curve.final_volume_ul, ...curve.levels[index]! };
}

/** What is in each level. */
export function levelContents(curve: CurveVolumes, contents: Contents): Content[] {
  return curve.levels.map((_, i) => mixContent(levelRecipe(curve, i), (id) => contents.get(id) ?? null));
}

/** Newest first; curves without a date last. */
export function byNewestCurve(a: CalibrationCurve, b: CalibrationCurve): number {
  return (b.prepared_on ?? '').localeCompare(a.prepared_on ?? '') || b.created_at.localeCompare(a.created_at);
}

// In the order they are thought of: what is measured, then what is the same everywhere.
const ROLE_ORDER = ['native', null, 'surrogate', 'internal', 'injection'];

export function roleOrder(role: string | null | undefined): number {
  const at = ROLE_ORDER.indexOf(role ?? null);
  return at < 0 ? ROLE_ORDER.length : at;
}

/** The concentration that most of the chemicals share, and whether all of them do. */
export interface MainConcentration {
  value: number;
  same: boolean;
}

export function mainConcentration(content: Pick<Content, 'chemicals'> | null | undefined): MainConcentration | null {
  if (!content?.chemicals.size) return null;
  const groups = byConcentration(content);
  const most = Math.max(...groups.map((g) => g.ids.length));
  return { value: groups.find((g) => g.ids.length === most)!.value, same: groups.length === 1 };
}

/** What a curve is called after: the native concentration of each level. */
export function nativeLevels(curve: CurveVolumes, known: Known): (MainConcentration | null)[] {
  const roleOf = (id: string) => known.standard(id)?.standard_role ?? null;
  const all = curve.levels.flatMap((l) => l.sources.map((s) => roleOf(s.standard_id)));
  // Without any native standard, the ones whose use was not entered are the best guess.
  const role = all.includes('native') ? 'native' : null;
  return curve.levels.map((level) => {
    const recipe = { final_volume_ul: curve.final_volume_ul, sources: level.sources.filter((s) => roleOf(s.standard_id) === role), solvents: [] };
    return mainConcentration(mixContent(recipe, (id) => known.contents.get(id) ?? null));
  });
}

/** The stock solution at the start of a chain of dilutions; a stock solution is its own. */
export function stockOf(id: string, known: Pick<Known, 'standard'>): string {
  const seen = new Set<string>();
  let at = id;
  while (!seen.has(at)) {
    seen.add(at);
    const recipe = known.standard(at)?.recipe ?? null;
    const from = kindOf(recipe) === 'dilution' ? recipe!.sources[0]! : null;
    if (!from || !isStandardSource(from) || !known.standard(from.standard_id)) break;
    at = from.standard_id;
  }
  return at;
}

export interface Cell {
  standardId: string;
  vial: number | null;
  volume: number;
}

/** One mix across the levels, whether it came from the stock or from a dilution of it. */
export interface Strip {
  /** Whose name the strip has. */
  standardId: string;
  role: string | null;
  cells: (Cell | null)[];
}

/** What goes in, a strip per mix. A stock and its dilutions share one if no level has both. */
export function curveStrips(curve: CurveVolumes, known: Pick<Known, 'standard'>): Strip[] {
  const rows = new Map<string, { id: string; cells: (Cell | null)[] }>();
  curve.levels.forEach((level, i) =>
    level.sources.forEach((s) => {
      const key = `${s.standard_id}:${s.vial ?? ''}`;
      const row = rows.get(key) ?? { id: s.standard_id, cells: curve.levels.map(() => null) };
      row.cells[i] = { standardId: s.standard_id, vial: s.vial ?? null, volume: s.volume_ul };
      rows.set(key, row);
    }),
  );
  const strips: (Strip & { stock: string })[] = [];
  for (const { id, cells } of rows.values()) {
    const stock = stockOf(id, known);
    const role = known.standard(id)?.standard_role ?? null;
    const shared = strips.find((x) => x.stock === stock && x.role === role && x.cells.every((c, i) => !c || !cells[i]));
    if (!shared) {
      strips.push({ standardId: id, role, stock, cells: [...cells] });
      continue;
    }
    cells.forEach((c, i) => {
      if (c) shared.cells[i] = c;
    });
    if (shared.standardId !== id) shared.standardId = stock;
  }
  return strips.sort((a, b) => roleOrder(a.role) - roleOrder(b.role));
}

/** Volumes of each solvent across the levels. */
export function curveSolvents(curve: CurveVolumes): { solvent: string; volumes: number[] }[] {
  const codes = [...new Set(curve.levels.flatMap((l) => l.solvents.map((s) => s.solvent)))];
  return codes.map((solvent) => ({
    solvent,
    volumes: curve.levels.map((l) => l.solvents.find((s) => s.solvent === solvent)?.volume_ul ?? 0),
  }));
}

/** Neighbours with the same key, together. */
export function runsOf<T>(items: T[], keyOf: (item: T) => string): { key: string; at: number; items: T[] }[] {
  const runs: { key: string; at: number; items: T[] }[] = [];
  items.forEach((item, at) => {
    const key = keyOf(item);
    const last = runs.at(-1);
    if (last?.key === key) last.items.push(item);
    else runs.push({ key, at, items: [item] });
  });
  return runs;
}

/** Curves with any of these standards in them. */
export function curvesWith(curves: CalibrationCurve[], ids: Set<string>): CalibrationCurve[] {
  return curves.filter((c) => c.levels.some((l) => l.sources.some((s) => ids.has(s.standard_id))));
}

/**
 * How a corrected standard changes a curve: the lowest and highest concentration of the
 * chemicals that change, before and after. Null when nothing does.
 */
export function curveChange(curve: CurveVolumes, before: Contents, after: Contents): { before: string; after: string } | null {
  const old = levelContents(curve, before);
  const now = levelContents(curve, after);
  const changed = new Set<string>();
  old.forEach((o, i) => {
    for (const id of new Set([...o.chemicals.keys(), ...now[i]!.chemicals.keys()])) {
      const only = (c: Content) => ({ ...c, chemicals: new Map([...c.chemicals].filter(([k]) => k === id)) });
      if (isDifferent(only(o), only(now[i]!))) changed.add(id);
    }
  });
  if (!changed.size) return null;
  const range = (levels: Content[]) => {
    const values = levels.flatMap((l, i) => [...l.chemicals].filter(([id]) => changed.has(id)).map(([id, c]) => [`${i} ${id}`, c] as const));
    return rangeText(concentrationRange({ chemicals: new Map(values), solvents: new Map(), unknown: [] })) || 'not known';
  };
  return { before: range(old), after: range(now) };
}

/** A curve as a table for a spreadsheet: volumes first, then every concentration. */
export function curveTable(
  curve: CurveVolumes,
  known: Known,
  names: {
    codeOf: (id: string, vial?: number | null) => string;
    solventName: (code: string) => string;
    chemicalName: (id: string) => string;
    roleName: (role: string | null) => string;
  },
): (string | number | null)[][] {
  const contents = levelContents(curve, known.contents);
  const rows: (string | number | null)[][] = [['', '', '', '', ...curve.levels.map((_, i) => levelLetter(i))]];
  const inside = new Set<string>();
  const standards = new Map<string, Cell>();
  for (const s of curve.levels.flatMap((l) => l.sources)) {
    standards.set(`${s.standard_id}:${s.vial ?? ''}`, { standardId: s.standard_id, vial: s.vial ?? null, volume: 0 });
  }
  const inOrder = [...standards.values()].sort(
    (a, b) => roleOrder(known.standard(a.standardId)?.standard_role) - roleOrder(known.standard(b.standardId)?.standard_role),
  );
  for (const { standardId, vial } of inOrder) {
    const s = known.standard(standardId);
    const volumes = curve.levels.map((l) => l.sources.find((x) => x.standard_id === standardId && (x.vial ?? null) === vial)?.volume_ul ?? 0);
    rows.push(['Added (µL)', names.codeOf(standardId, vial), s?.name ?? '', names.roleName(s?.standard_role ?? null), ...volumes]);
  }
  for (const { solvent, volumes } of curveSolvents(curve)) rows.push(['Added (µL)', '', names.solventName(solvent), 'Solvent', ...volumes]);
  for (const { standardId } of inOrder) {
    for (const id of known.contents.get(standardId)?.chemicals.keys() ?? []) {
      if (inside.has(id)) continue;
      inside.add(id);
      const values = contents.map((c) => Number((c.chemicals.get(id) ?? 0).toPrecision(10)));
      rows.push(['Concentration (pg/µL)', '', names.chemicalName(id), names.roleName(known.standard(standardId)?.standard_role ?? null), ...values]);
    }
  }
  return rows;
}
