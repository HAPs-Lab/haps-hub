import { useCallback, useMemo } from 'react';
import { fetchHubAdmin, fetchPeople, fetchVocab, useLoad } from './data';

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
    const [people, admin] = await Promise.all([fetchPeople(), fetchHubAdmin()]);
    return { people, adminId: admin?.person_id ?? null, adminRowId: admin?.id ?? null };
  }, []);
  return useLoad(load);
}
