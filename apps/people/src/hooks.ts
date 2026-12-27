import { useCallback, useMemo } from 'react';
import { fetchPeopleWithDetails } from 'core/data';
import { useLoad as useCoreLoad, type Look } from 'core/ui';
import { GraduationCap, Handshake, MapPin, Microscope, Plane, UserRound } from 'core/ui/icons';
import { fetchHubAdmin, fetchVocab } from './data';
import { PEOPLE_RULES } from './logic';

/** Loads data for a screen, with this app's wording for errors. */
export function useLoad<T>(load: () => Promise<T>) {
  return useCoreLoad(load, PEOPLE_RULES);
}

const KIND_LOOKS: Record<string, Look> = {
  lab_member: { icon: Microscope, tone: 'teal' },
  student: { icon: GraduationCap, tone: 'blue' },
  visitor: { icon: Plane, tone: 'orange' },
  site_contact: { icon: MapPin, tone: 'green' },
  partner: { icon: Handshake, tone: 'pink' },
};

/** Icon and colour of each kind of person; kinds added later get a neutral one. */
export function kindLook(code: string): Look {
  return KIND_LOOKS[code] ?? { icon: UserRound, tone: 'stone' };
}

/** Person kinds from the person_kind list: labels by code, and the entries that can be picked. */
export function usePersonKinds() {
  const load = useCallback(() => fetchVocab('person_kind'), []);
  const { data, error } = useLoad(load);
  return useMemo(() => {
    const entries = (data ?? []).filter((v) => v.project_id === null);
    const labels = new Map(entries.map((v) => [v.code, v.label]));
    return {
      entries,
      error,
      label: (code: string) => labels.get(code) ?? code,
    };
  }, [data, error]);
}

/** Everyone, plus which of them is the Hub admin. */
export function usePeople() {
  const load = useCallback(async () => {
    const [people, admin] = await Promise.all([fetchPeopleWithDetails(), fetchHubAdmin()]);
    return { people, adminId: admin?.person_id ?? null, adminRowId: admin?.id ?? null };
  }, []);
  return useLoad(load);
}
