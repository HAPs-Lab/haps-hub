import type { StandardColumns } from './models';

/** Chemicals the lab works with; one list for every app. */
export interface Chemical extends StandardColumns {
  name: string;
  synonyms: string | null;
  cas: string | null;
  compound_class: string | null;
  molecular_weight_g_mol: number | null;
  notes: string | null;
  needs_review: boolean;
}

/** Something from a commercial bottle, which can hold several chemicals. */
export interface BottleSource {
  volume_ul: number;
  vendor?: string | null;
  catalogue_code?: string | null;
  /** Vocabulary list solvent. */
  solvent?: string | null;
  chemicals: { chemical_id: string; concentration_pg_ul: number }[];
}

/** Something from another standard of the register. */
export interface StandardSource {
  volume_ul: number;
  standard_id: string;
  /** Position of the vial used (1 = a), when it has several. */
  vial?: number | null;
}

export type RecipeSource = BottleSource | StandardSource;

/** How a standard was made. The database checks that the volumes add up to the final volume. */
export interface Recipe {
  final_volume_ul: number;
  sources: RecipeSource[];
  solvents: { solvent: string; volume_ul: number }[];
}

export interface Standard extends StandardColumns {
  /** With number: the usual code (RP284). Both empty for codes that do not follow the pattern. */
  initials: string | null;
  number: number | null;
  /** Without the vial letter. */
  code: string;
  name: string;
  standard_role: string | null;
  /** How many identical vials. More than one have letters. */
  vials: number;
  /** Positions of the vials marked as empty. */
  empty_vials: number[];
  prepared_by: string | null;
  prepared_on: string | null;
  recipe: Recipe | null;
  notes: string | null;
  needs_review: boolean;
}

export function isStandardSource(source: RecipeSource): source is StandardSource {
  return 'standard_id' in source;
}

/** Letter of a vial by its position: 1 is a. */
export function vialLetter(position: number): string {
  return String.fromCharCode(96 + position);
}

/** The label on a vial: RP284c, or just RP284 when there is only one. */
export function vialCode(standard: Pick<Standard, 'code' | 'vials'>, position: number | null | undefined): string {
  return standard.vials > 1 && position ? standard.code + vialLetter(position) : standard.code;
}

/** "10,000" or "0.25": a volume or concentration as people write it. */
export function formatAmount(value: number, digits = 10): string {
  return value.toLocaleString('en', { maximumSignificantDigits: digits });
}

const PART = 'recipe:';

/** True for the lines a recipe is split into by readableValues(). */
export function isRecipePart(column: string): boolean {
  return column.startsWith(PART);
}

/**
 * A standard's values with the recipe split into one line per thing that goes in, so that
 * a history shows only the lines that changed. Other records stay as they are.
 */
export function readableValues(values: Record<string, unknown> | null): Record<string, unknown> | null {
  if (!values || !('recipe' in values)) return values;
  const { recipe: stored, empty_vials, ...rest } = values;
  const out: Record<string, unknown> = rest;
  const empty = (empty_vials as number[] | null) ?? [];
  out.empty_vials = empty.length === 0 ? null : values.vials === 1 ? 'yes' : empty.map(vialLetter).join(', ');

  const recipe = stored as Recipe | null;
  if (!recipe) return out;
  const add = (key: string, value: string) => {
    let name = PART + key;
    for (let n = 2; name in out; n++) name = `${PART}${key}:${n}`;
    out[name] = value;
  };
  const volume = (v: number) => `${formatAmount(v)} µL`;
  add('final', volume(recipe.final_volume_ul));
  for (const s of recipe.sources) {
    if (isStandardSource(s)) {
      add(`from:${s.standard_id}`, volume(s.volume_ul) + (s.vial ? ` of vial ${vialLetter(s.vial)}` : ''));
    } else {
      const bottle = [s.vendor, s.catalogue_code, s.solvent && `in ${s.solvent}`].filter(Boolean).join(' ');
      for (const c of s.chemicals) {
        add(
          `from:${c.chemical_id}`,
          `${volume(s.volume_ul)} at ${formatAmount(c.concentration_pg_ul)} pg/µL${bottle && ` (${bottle})`}`,
        );
      }
    }
  }
  for (const s of recipe.solvents) add(`solvent:${s.solvent}`, volume(s.volume_ul));
  return out;
}

/** What to call one of those lines. `names` are the names of the linked records. */
export function recipePartLabel(column: string, names: Record<string, string>): string {
  const [, kind, id = ''] = column.split(':');
  if (kind === 'final') return 'final volume';
  return kind === 'from' ? (names[id] ?? 'linked') : id;
}
