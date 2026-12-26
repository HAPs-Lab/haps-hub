/**
 * Pure helpers of the Standards app (no Supabase calls), covered by logic.test.ts:
 * reading what people type, and turning the form of a recipe into a recipe and back.
 */
import {
  formatAmount,
  friendlyError,
  isStandardSource,
  type BottleSource,
  type Chemical,
  type ErrorRules,
  type Recipe,
  type Standard,
} from 'core/data';
import { dilutionFactor, kindOf, type Content } from './recipe';

/**
 * A number typed by a person: "10,000", "10 000", "0.5" and "0,5" all work. A comma is a
 * decimal sign unless it separates thousands. Null if empty, NaN if it is not a number.
 */
export function parseAmount(text: string): number | null {
  const t = text.replace(/[\s\u00a0\u202f]/g, '');
  if (t === '') return null;
  if (/^[1-9]\d{0,2}(,\d{3})+(\.\d+)?$/.test(t)) return Number(t.replaceAll(',', ''));
  return Number(t.replace(',', '.'));
}

const isPositive = (n: number | null): n is number => n !== null && Number.isFinite(n) && n > 0;

/** Rounding errors of the computer are far below this; no pipette is this fine. */
const tidy = (n: number) => Math.round(n * 1e6) / 1e6;

function plain(text: string): string {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

/** True when every word of the search appears somewhere in the texts. */
export function matches(query: string, texts: (string | null | undefined)[]): boolean {
  const all = plain(texts.filter(Boolean).join(' '));
  return plain(query)
    .split(/\s+/)
    .every((w) => all.includes(w));
}

/** Names a chemical goes by, apart from its own. */
export function otherNames(chemical: Pick<Chemical, 'synonyms'>): string[] {
  return (chemical.synonyms ?? '').split(/[,;]/).map((s) => s.trim()).filter(Boolean);
}

export interface ChemicalRow {
  key: number;
  name: string;
  cas: string;
  synonyms: string;
}

/** What is wrong with a new chemical, or worth knowing before it is added. */
export function checkChemical(row: ChemicalRow, rows: ChemicalRow[], known: Pick<Chemical, 'name' | 'cas' | 'synonyms'>[]): { stop?: string; hint?: string } {
  const same = (a: string, b: string) => plain(a) === plain(b);
  const name = row.name.trim();
  if (!name) return row.cas.trim() || row.synonyms.trim() ? { stop: 'Enter a name.' } : {};
  if (known.some((c) => same(c.name, name))) return { stop: 'Already in the list.' };
  if (rows.some((r) => r.key !== row.key && same(r.name, name))) return { stop: 'Entered twice.' };
  if (row.cas.trim() && !isCas(row.cas.trim())) return { stop: 'This CAS number is not valid. Check its digits.' };
  const alias = known.find((c) => otherNames(c).some((n) => same(n, name)));
  if (alias) return { hint: `${alias.name} is also called this. Is it the same one?` };
  const twin = row.cas.trim() ? known.find((c) => c.cas === row.cas.trim()) : undefined;
  return twin ? { hint: `${twin.name} has the same CAS number. That is fine for a labelled one.` } : {};
}

/** What a standard can be searched by. */
export interface Searchable {
  /** Its own words: code, name, notes, labels of the bottles. */
  own: (string | null | undefined)[];
  /** The words of each chemical in it. */
  chemicals: (string | null | undefined)[][];
}

/**
 * Finds items by typing. The best answers have every word in one place: the item's own words,
 * or one of its chemicals. Only without any of those do the words count wherever they are, so
 * that "example 52" does not also bring everything whose number happens to have a 52.
 */
export function find<T>(query: string, items: T[], wordsOf: (item: T) => Searchable): T[] {
  if (!query.trim()) return items;
  const all = items.map((item) => ({ item, words: wordsOf(item) }));
  const best = all.filter(({ words }) => matches(query, words.own) || words.chemicals.some((c) => matches(query, c)));
  const found = best.length ? best : all.filter(({ words }) => matches(query, [...words.own, ...words.chemicals.flat()]));
  return found.map((x) => x.item);
}

/**
 * Chemicals that made a standard show up in a search, when its own code and name did not:
 * the ones that match all of it, or else the most of its words.
 */
export function foundBy(query: string, own: (string | null)[], chemicals: Pick<Chemical, 'id' | 'name' | 'synonyms' | 'cas'>[]): string[] {
  const words = query.trim().split(/\s+/).filter((w) => w.length > 1);
  if (!words.length || matches(query, own)) return [];
  const exact = chemicals.filter((c) => matches(query, [c.name, c.synonyms, c.cas]));
  if (exact.length) return exact.map((c) => c.id);
  const left = words.filter((w) => !matches(w, own));
  const hits = (c: (typeof chemicals)[number]) => left.filter((w) => matches(w, [c.name, c.synonyms, c.cas])).length;
  const most = Math.max(0, ...chemicals.map(hits));
  return most ? chemicals.filter((c) => hits(c) === most).map((c) => c.id) : [];
}

/** A day as stored (2026-03-05), in words and never shifted by the time zone. */
export function formatDay(day: string): string {
  return new Date(`${day}T12:00:00`).toLocaleDateString('en-CA', { day: 'numeric', month: 'short', year: 'numeric' });
}

/** Today as the date fields want it. */
export const today = () => new Date().toLocaleDateString('en-CA');

/** The number after the highest one in the register; null when it is still empty. */
export function nextNumber(standards: Pick<Standard, 'number'>[]): number | null {
  const highest = Math.max(0, ...standards.map((s) => s.number ?? 0));
  return highest ? highest + 1 : null;
}

/** Newest first: by number, then the codes that do not follow the pattern. */
export function byNewest(a: Pick<Standard, 'number' | 'code'>, b: Pick<Standard, 'number' | 'code'>): number {
  return (b.number ?? 0) - (a.number ?? 0) || a.code.localeCompare(b.code, 'en', { numeric: true });
}

/** "PCB mix 1:10"; a dilution of "PCB mix 1:10" becomes "PCB mix 1:100". */
export function dilutionName(parent: string, factor: number): string {
  const [, base = parent, before] = /^(.*\S)\s+1:(\d+(?:\.\d+)?)$/.exec(parent) ?? [];
  return `${base} 1:${formatAmount(factor * Number(before ?? 1), 4)}`;
}

/** Nothing left in any vial. */
export function isAllEmpty(s: Pick<Standard, 'vials' | 'empty_vials'>): boolean {
  return s.empty_vials.length >= s.vials;
}

/** CAS numbers end in a check digit, which catches most typing mistakes. */
export function isCas(text: string): boolean {
  if (!/^[1-9]\d{1,6}-\d{2}-\d$/.test(text)) return false;
  const digits = text.replaceAll('-', '');
  const sum = [...digits.slice(0, -1)].reverse().reduce((total, d, i) => total + Number(d) * (i + 1), 0);
  return sum % 10 === Number(digits.at(-1));
}

/** "1,000" or "500 – 1,000", in pg/µL. */
export function rangeText(range: [number, number] | null): string {
  if (!range) return '';
  const [low, high] = range.map((n) => formatAmount(n, 5));
  return low === high ? low! : `${low} – ${high}`;
}

/** Chemicals that read the same concentration, together: most standards are one or two of these. */
export function byConcentration(content: Pick<Content, 'chemicals'>): { value: number; ids: string[] }[] {
  const groups = new Map<string, { value: number; ids: string[] }>();
  for (const [id, value] of content.chemicals) {
    const text = formatAmount(value, 5);
    const group = groups.get(text);
    if (group) group.ids.push(id);
    else groups.set(text, { value, ids: [id] });
  }
  return [...groups.values()].sort((a, b) => b.value - a.value);
}

/** Bottles that went in the same way (volume, concentration, solvent), together. */
export function likeBottles(bottles: BottleSource[]): BottleSource[][] {
  const groups = new Map<string, BottleSource[]>();
  bottles.forEach((b, i) => {
    // A bottle with several chemicals stands by itself.
    const key = b.chemicals.length > 1 ? `own ${i}` : [b.volume_ul, b.chemicals[0]!.concentration_pg_ul, b.solvent].join();
    groups.set(key, [...(groups.get(key) ?? []), b]);
  });
  return [...groups.values()];
}

/** True when a correction changes what is in a standard by more than rounding. */
export function isDifferent(a: Content | undefined, b: Content | undefined): boolean {
  if (!a || !b) return a !== b;
  if (a.chemicals.size !== b.chemicals.size) return true;
  return [...a.chemicals].some(([id, c]) => Math.abs((b.chemicals.get(id) ?? 0) - c) > c * 1e-9);
}

// ---------------------------------------------------------------------------
// The form of a recipe: text as typed, so that nothing jumps while typing.
// ---------------------------------------------------------------------------

export interface BottleDraft {
  key: number;
  kind: 'bottle';
  volume: string;
  vendor: string;
  catalogue: string;
  solvent: string;
  /** Usually one; a commercial mix has several. */
  chemicals: { id: string; concentration: string }[];
}
export interface StandardDraft {
  key: number;
  kind: 'standard';
  volume: string;
  standardId: string;
  vial: number;
}
export interface RecipeDraft {
  finalVolume: string;
  sources: (BottleDraft | StandardDraft)[];
  /** The first one fills up to the final volume, so its volume is computed. */
  solvents: { key: number; solvent: string; volume: string }[];
}

let lastKey = 0;
/** Keeps rows apart on the screen. */
export const newKey = () => ++lastKey;

const asText = (n: number) => String(n);

/** The last bottle of just this chemical in the register, to start from the same details. */
export function lastBottleOf(id: string, standards: Pick<Standard, 'number' | 'code' | 'recipe'>[]): BottleSource | undefined {
  for (const s of [...standards].sort(byNewest)) {
    for (const source of s.recipe?.sources ?? []) {
      if (!isStandardSource(source) && source.chemicals.length === 1 && source.chemicals[0]!.chemical_id === id) return source;
    }
  }
  return undefined;
}

/** Vendors used so far, to choose from. */
export function vendorsOf(standards: Pick<Standard, 'recipe'>[]): string[] {
  const all = standards.flatMap((s) => s.recipe?.sources ?? []).map((x) => (isStandardSource(x) ? null : x.vendor));
  return [...new Set(all.filter((v): v is string => !!v))].sort((a, b) => a.localeCompare(b));
}

/** A bottle for each chemical, or one bottle with all of them. */
export function newBottles(
  ids: string[],
  same: {
    together: boolean;
    /** What is the same for all of them; empty means as in the last bottle of each. */
    concentration: string;
    volume: string;
    vendor: string;
    solvent: string;
    standards: Pick<Standard, 'number' | 'code' | 'recipe'>[];
  },
): BottleDraft[] {
  const groups = same.together ? [ids] : ids.map((id) => [id]);
  return groups.map((group) => {
    const last = group.length === 1 ? lastBottleOf(group[0]!, same.standards) : undefined;
    return {
      key: newKey(),
      kind: 'bottle',
      volume: same.volume,
      vendor: same.vendor.trim() || (last?.vendor ?? ''),
      // A code belongs to its vendor.
      catalogue: same.vendor.trim() && same.vendor.trim() !== last?.vendor ? '' : (last?.catalogue_code ?? ''),
      solvent: same.solvent || (last?.solvent ?? ''),
      chemicals: group.map((id) => ({
        id,
        concentration: same.concentration || (last ? asText(last.chemicals[0]!.concentration_pg_ul) : ''),
      })),
    };
  });
}

export function emptyStandard(standard?: Pick<Standard, 'id' | 'vials' | 'empty_vials'>): StandardDraft {
  return { key: newKey(), kind: 'standard', volume: '', standardId: standard?.id ?? '', vial: firstVial(standard) };
}

/** The first vial that is not empty. */
export function firstVial(standard?: Pick<Standard, 'vials' | 'empty_vials'>): number {
  for (let v = 1; v <= (standard?.vials ?? 0); v++) if (!standard!.empty_vials.includes(v)) return v;
  return 1;
}

export function emptyRecipe(sources: RecipeDraft['sources'] = [], solvent = ''): RecipeDraft {
  return { finalVolume: '', sources, solvents: [{ key: newKey(), solvent, volume: '' }] };
}

export function toDraft(recipe: Recipe): RecipeDraft {
  const solvents = recipe.solvents.map((s) => ({ key: newKey(), solvent: s.solvent, volume: asText(s.volume_ul) }));
  return {
    finalVolume: asText(recipe.final_volume_ul),
    sources: recipe.sources.map((s) =>
      isStandardSource(s)
        ? { key: newKey(), kind: 'standard', volume: asText(s.volume_ul), standardId: s.standard_id, vial: s.vial ?? 1 }
        : {
            key: newKey(),
            kind: 'bottle',
            volume: asText(s.volume_ul),
            vendor: s.vendor ?? '',
            catalogue: s.catalogue_code ?? '',
            solvent: s.solvent ?? '',
            chemicals: s.chemicals.map((c) => ({ id: c.chemical_id, concentration: asText(c.concentration_pg_ul) })),
          },
    ),
    solvents: solvents.length ? solvents : [{ key: newKey(), solvent: '', volume: '' }],
  };
}

/** Makes it a 1:factor dilution: from the final volume if there is one, else from what is added. */
export function setFactor(draft: RecipeDraft, factor: number): RecipeDraft {
  const [source] = draft.sources;
  const final = parseAmount(draft.finalVolume);
  const volume = parseAmount(source?.volume ?? '');
  const total = isPositive(final) ? final : isPositive(volume) ? volume * factor : 10000;
  return {
    ...draft,
    finalVolume: isPositive(final) ? draft.finalVolume : asText(tidy(total)),
    sources: draft.sources.map((s) => (s === source ? { ...s, volume: asText(tidy(total / factor)) } : s)),
  };
}

export interface ReadRecipe {
  /** Ready to save; null while something is missing. */
  recipe: Recipe | null;
  /** What can be computed so far, to show while typing. */
  preview: Recipe | null;
  /** µL of the first solvent; null when it cannot be computed. */
  fill: number | null;
  problems: string[];
}

/** Reads the form. `standards` are the ones that can be used in it. */
export function readRecipe(
  draft: RecipeDraft,
  standards: Pick<Standard, 'id' | 'code' | 'vials'>[],
  nameOf: (chemicalId: string) => string,
): ReadRecipe {
  const problems: string[] = [];
  const final = parseAmount(draft.finalVolume);
  const sources: Recipe['sources'] = [];
  const shown: Recipe['sources'] = [];
  let used = 0;

  for (const s of draft.sources) {
    const volume = parseAmount(s.volume);
    const volumeOk = isPositive(volume);
    if (volumeOk) used += volume;
    if (s.kind === 'standard') {
      const standard = standards.find((x) => x.id === s.standardId);
      if (!standard) problems.push('Choose the standard that goes in.');
      else if (!volumeOk) problems.push(`Enter how many µL of ${standard.code} go in.`);
      else {
        const source = { volume_ul: volume, standard_id: standard.id, ...(standard.vials > 1 ? { vial: s.vial } : {}) };
        sources.push(source);
        shown.push(source);
      }
      continue;
    }
    const inside: { chemical_id: string; concentration_pg_ul: number }[] = [];
    for (const c of s.chemicals) {
      const concentration = parseAmount(c.concentration);
      if (isPositive(concentration)) inside.push({ chemical_id: c.id, concentration_pg_ul: concentration });
      else problems.push(`Enter the concentration of ${nameOf(c.id)} in the bottle.`);
    }
    if (!volumeOk) problems.push(`Enter how many µL of ${s.chemicals.map((c) => nameOf(c.id)).join(', ')} go in.`);
    if (volumeOk) {
      const source = {
        volume_ul: volume,
        vendor: s.vendor.trim() || null,
        catalogue_code: s.catalogue.trim() || null,
        solvent: s.solvent || null,
        chemicals: inside,
      };
      if (inside.length === s.chemicals.length) sources.push(source);
      shown.push(source);
    }
  }
  if (draft.sources.length === 0) problems.push('Add the chemicals or standards that go in.');

  const [first, ...others] = draft.solvents;
  const solvents: Recipe['solvents'] = [];
  for (const s of others) {
    const volume = parseAmount(s.volume);
    if (isPositive(volume)) used += volume;
    if (s.solvent && isPositive(volume)) solvents.push({ solvent: s.solvent, volume_ul: volume });
    else problems.push('Enter every solvent with its volume, or take it out.');
  }

  let fill: number | null = null;
  if (!isPositive(final)) problems.push('Enter the final volume.');
  else {
    fill = tidy(final - used);
    if (fill < 0) problems.push(`What goes in adds up to ${formatAmount(tidy(used))} µL, more than the final volume.`);
    if (fill > 0) {
      if (first?.solvent) solvents.unshift({ solvent: first.solvent, volume_ul: fill });
      else problems.push('Choose the solvent it is filled up with.');
    }
  }

  const unique = [...new Set(problems)];
  return {
    recipe: unique.length || !isPositive(final) ? null : { final_volume_ul: final, sources, solvents },
    preview: isPositive(final) && fill !== null && fill >= 0 ? { final_volume_ul: final, sources: shown, solvents } : null,
    fill,
    problems: unique,
  };
}

/** What kind of standard it is: "Stock solution", "1:10 of AB301b". */
export function recipeSummary(recipe: Recipe | null, codeOf: (id: string, vial?: number | null) => string): string {
  if (!recipe) return 'Recipe not entered yet';
  if (kindOf(recipe) === 'dilution') {
    const source = recipe.sources[0]!;
    if (isStandardSource(source)) return `1:${formatAmount(dilutionFactor(recipe), 4)} of ${codeOf(source.standard_id, source.vial)}`;
  }
  return 'Stock solution';
}

/** Wording for database errors that mean something specific in this app. */
export const STANDARD_RULES: ErrorRules = {
  '23505': (where) => {
    if (where.includes('standards_number')) return 'This number is already taken. Choose the next one.';
    if (where.includes('standards_code')) return 'Another standard already has this code.';
    if (where.includes('calibration_curves_name')) return 'There is already a curve with this name on this day. Change the name or the date.';
    if (where.includes('chemicals_name')) return 'This chemical is already in the list.';
    return undefined;
  },
  '23503': (where) => where.match(/(It is used in the .*\.|One of these vials[^.]*\.|A (?:standard or vial|chemical) in the recipe[^.]*\.)/)?.[0],
};

export function standardError(error: unknown): string {
  return friendlyError(error, STANDARD_RULES);
}
