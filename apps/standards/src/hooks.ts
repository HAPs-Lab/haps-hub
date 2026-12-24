import { useCallback, useMemo } from 'react';
import { vialCode, type Chemical, type Person, type Standard, type VocabEntry } from 'core/data';
import { useLoad, type Tone } from 'core/ui';
import { fetchChemicals, fetchLists, fetchPeople, fetchStandards } from './data';
import { STANDARD_RULES } from './logic';
import { allContents, type Contents } from './recipe';

/** Everything the screens work with: the register is small enough to load whole. */
export interface Register {
  standards: Standard[];
  chemicals: Chemical[];
  people: Person[];
  roles: VocabEntry[];
  solvents: VocabEntry[];
  /** What is in each standard that has a recipe. */
  contents: Contents;
  standard: (id: string) => Standard | undefined;
  chemicalName: (id: string) => string;
  solventName: (code: string) => string;
  /** "RP284c" for a vial of a standard. */
  codeOf: (id: string, vial?: number | null) => string;
}

export function useRegister() {
  const load = useCallback(
    () => Promise.all([fetchStandards(), fetchChemicals(), fetchPeople(), fetchLists()]),
    [],
  );
  const { data: loaded, error, reload } = useLoad(load, STANDARD_RULES);
  const data = useMemo<Register | null>(() => {
    if (!loaded) return null;
    const [standards, chemicals, people, lists] = loaded;
    const byId = new Map(standards.map((s) => [s.id, s]));
    const names = new Map(chemicals.map((c) => [c.id, c.name]));
    const solvents = lists.filter((v) => v.list === 'solvent');
    return {
      standards,
      chemicals,
      people,
      roles: lists.filter((v) => v.list === 'standard_role'),
      solvents,
      contents: allContents(standards),
      standard: (id) => byId.get(id),
      chemicalName: (id) => names.get(id) ?? 'Unknown chemical',
      solventName: (code) => solvents.find((v) => v.code === code)?.label ?? (code || 'Not known'),
      codeOf: (id, vial) => {
        const s = byId.get(id);
        return s ? vialCode(s, vial) : '?';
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
