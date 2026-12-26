import { useCallback, useMemo } from 'react';
import { isStandardSource, vialCode, type CalibrationCurve, type Chemical, type Person, type Standard, type VocabEntry } from 'core/data';
import { useLoad, type Tone } from 'core/ui';
import { byNewestCurve } from './curve';
import { fetchChemicals, fetchCurves, fetchLists, fetchPeople, fetchStandards } from './data';
import { STANDARD_RULES, type Searchable } from './logic';
import { allContents, type Contents } from './recipe';

/** Everything the screens work with: the register is small enough to load whole. */
export interface Register {
  standards: Standard[];
  chemicals: Chemical[];
  /** Newest first. */
  curves: CalibrationCurve[];
  people: Person[];
  roles: VocabEntry[];
  solvents: VocabEntry[];
  /** What is in each standard that has a recipe. */
  contents: Contents;
  standard: (id: string) => Standard | undefined;
  chemical: (id: string) => Chemical | undefined;
  chemicalName: (id: string) => string;
  solventName: (code: string) => string;
  /** "RP284c" for a vial of a standard. */
  codeOf: (id: string, vial?: number | null) => string;
  /** "Native"; empty when the use was not entered. */
  roleName: (role: string | null) => string;
  /** Everything someone could remember a standard by, for searching. */
  words: (standard: Standard) => Searchable;
}

export function useRegister() {
  const load = useCallback(
    () => Promise.all([fetchStandards(), fetchChemicals(), fetchPeople(), fetchLists(), fetchCurves()]),
    [],
  );
  const { data: loaded, error, reload } = useLoad(load, STANDARD_RULES);
  const data = useMemo<Register | null>(() => {
    if (!loaded) return null;
    const [standards, chemicals, people, lists, curves] = loaded;
    const byId = new Map(standards.map((s) => [s.id, s]));
    const chemical = new Map(chemicals.map((c) => [c.id, c]));
    const solvents = lists.filter((v) => v.list === 'solvent');
    const roles = lists.filter((v) => v.list === 'standard_role');
    const contents = allContents(standards);
    return {
      standards,
      chemicals,
      curves: [...curves].sort(byNewestCurve),
      people,
      roles,
      solvents,
      contents,
      standard: (id) => byId.get(id),
      chemical: (id) => chemical.get(id),
      chemicalName: (id) => chemical.get(id)?.name ?? 'Unknown chemical',
      solventName: (code) => solvents.find((v) => v.code === code)?.label ?? (code || 'Not known'),
      codeOf: (id, vial) => {
        const s = byId.get(id);
        return s ? vialCode(s, vial) : '?';
      },
      roleName: (role) => roles.find((r) => r.code === role)?.label ?? '',
      words: (s) => {
        const inside = [...(contents.get(s.id)?.chemicals.keys() ?? [])].map((id) => chemical.get(id));
        const labels = (s.recipe?.sources ?? []).flatMap((x) => (isStandardSource(x) ? [] : [x.vendor, x.catalogue_code]));
        return { own: [s.code, s.name, s.notes, ...labels], chemicals: inside.map((c) => [c?.name, c?.synonyms, c?.cas]) };
      },
    };
  }, [loaded]);
  return { data, error, reload };
}

const ROLE_TONES: Record<string, Tone> = { native: 'teal', surrogate: 'amber', injection: 'violet', internal: 'blue' };

/** Colour of a standard's vial, by its use; uses added later get a neutral one. */
export function roleTone(role: string | null): Tone {
  return ROLE_TONES[role ?? ''] ?? 'stone';
}

const PART_TONES: Tone[] = ['pink', 'orange', 'amber', 'lime', 'teal', 'blue', 'violet'];

/** Colour of what goes into a recipe, by its place in it. */
export function partTone(i: number): Tone {
  return PART_TONES[i % PART_TONES.length]!;
}
