/**
 * The arithmetic of standards (no Supabase calls), covered by recipe.test.ts. Nothing
 * computed here is stored: change a recipe, and everything made from it follows.
 *
 * Volumes are in µL and concentrations in pg/µL. Volumes are taken as additive.
 */
import { isStandardSource, type Recipe, type Standard } from 'core/data';

/** What is in a finished standard. */
export interface Content {
  /** pg/µL of each chemical, by its key. */
  chemicals: Map<string, number>;
  /** Share of the volume (0 to 1) of each solvent, by its code; '' is not known. */
  solvents: Map<string, number>;
  /** Standards without a recipe that this one is made from: what they bring is missing here. */
  unknown: string[];
}

export type Contents = Map<string, Content>;

function add(map: Map<string, number>, key: string, amount: number) {
  map.set(key, (map.get(key) ?? 0) + amount);
}

/** What comes out of a recipe, given what is in the standards it uses. */
export function mixContent(recipe: Recipe, contentOf: (standardId: string) => Content | null): Content {
  const chemicals = new Map<string, number>();
  const solvents = new Map<string, number>();
  const unknown = new Set<string>();
  for (const source of recipe.sources) {
    const share = source.volume_ul / recipe.final_volume_ul;
    if (!isStandardSource(source)) {
      source.chemicals.forEach((c) => add(chemicals, c.chemical_id, c.concentration_pg_ul * share));
      add(solvents, source.solvent ?? '', share);
      continue;
    }
    const inside = contentOf(source.standard_id);
    if (!inside) {
      unknown.add(source.standard_id);
      add(solvents, '', share);
      continue;
    }
    inside.chemicals.forEach((c, id) => add(chemicals, id, c * share));
    inside.solvents.forEach((s, code) => add(solvents, code, s * share));
    inside.unknown.forEach((id) => unknown.add(id));
  }
  for (const s of recipe.solvents) add(solvents, s.solvent, s.volume_ul / recipe.final_volume_ul);
  return { chemicals, solvents, unknown: [...unknown] };
}

/** What is in every standard with a recipe. */
export function allContents(standards: Pick<Standard, 'id' | 'recipe'>[]): Contents {
  const byId = new Map(standards.map((s) => [s.id, s]));
  const done: Contents = new Map();
  const open = new Set<string>();
  function contentOf(id: string): Content | null {
    const known = done.get(id);
    if (known) return known;
    const recipe = byId.get(id)?.recipe;
    // The database refuses circles; this only makes sure one could never freeze the page.
    if (!recipe || open.has(id)) return null;
    open.add(id);
    const content = mixContent(recipe, contentOf);
    open.delete(id);
    done.set(id, content);
    return content;
  }
  standards.forEach((s) => contentOf(s.id));
  return done;
}

/** Standards made directly from this one. */
export function madeFrom<T extends Pick<Standard, 'id' | 'recipe'>>(standards: T[], id: string): T[] {
  return standards.filter((s) => s.recipe?.sources.some((x) => isStandardSource(x) && x.standard_id === id));
}

/** Standards made from this one, directly or through others. */
export function descendants<T extends Pick<Standard, 'id' | 'recipe'>>(standards: T[], id: string): T[] {
  const found = new Map<string, T>();
  const visit = (from: string) => {
    for (const s of madeFrom(standards, from)) {
      if (found.has(s.id)) continue;
      found.set(s.id, s);
      visit(s.id);
    }
  };
  visit(id);
  return [...found.values()];
}

export type Kind = 'mix' | 'dilution';

/** One standard and only solvent is a dilution; anything else is a mix. Null without a recipe. */
export function kindOf(recipe: Recipe | null): Kind | null {
  if (!recipe) return null;
  return recipe.sources.length === 1 && isStandardSource(recipe.sources[0]!) ? 'dilution' : 'mix';
}

/** 10 for a 1:10 dilution (one part in ten parts in total). */
export function dilutionFactor(recipe: Recipe): number {
  return recipe.final_volume_ul / recipe.sources[0]!.volume_ul;
}

/** Lowest and highest concentration, or null when nothing is known. */
export function concentrationRange(content: Content | null | undefined): [low: number, high: number] | null {
  if (!content?.chemicals.size) return null;
  const all = [...content.chemicals.values()];
  return [Math.min(...all), Math.max(...all)];
}
