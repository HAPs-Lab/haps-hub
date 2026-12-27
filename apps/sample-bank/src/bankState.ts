import { useCallback, useMemo, useState } from 'react';
import { useAuth } from 'core/auth';
import { canEdit, type PersonWithDetails, type SampleEventKind, type SampleRow } from 'core/data';
import { useLoad } from 'core/ui';
import { lastPlace, staffOf, type Bank, type Scope } from './bank';
import { fetchLists } from './data';

const NONE: ReadonlyMap<string, SampleRow> = new Map();

/**
 * Loads the lists once and keeps what the pages share: what is shown and what is chosen.
 * Belongs above the page frame, which starts its contents anew on every page change.
 */
export function useBankState(): { bank: Bank | null; error: string | null } {
  const { access } = useAuth();
  const { data: lists, error } = useLoad(fetchLists);
  // Until somebody picks: the first network, this year, all samplers.
  const [picked, setPicked] = useState<Partial<Scope>>({});
  const [chosen, setChosen] = useState(NONE);
  const [version, setVersion] = useState(0);
  const me = access?.person?.id ?? null;
  const mayEdit = canEdit(access, 'sample-bank');

  const setScope = useCallback((change: Partial<Scope>) => setPicked((s) => ({ ...s, ...change })), []);
  const choose = useCallback((rows: SampleRow[], on?: boolean) => {
    setChosen((now) => {
      const next = new Map(now);
      // Without `on`: all of them, or none if they all were chosen.
      const add = on ?? rows.some((r) => !now.has(r.id));
      for (const r of rows) {
        if (add) next.set(r.id, r);
        else next.delete(r.id);
      }
      return next;
    });
  }, []);
  const chooseNone = useCallback(() => setChosen(NONE), []);
  const changed = useCallback(() => setVersion((v) => v + 1), []);

  const looked = useMemo(() => {
    if (!lists) return null;
    const { projects, sites, contacts, people, vocab } = lists;
    const siteById = new Map(sites.map((s) => [s.id, s]));
    const personById = new Map(people.map((p) => [p.id, p]));
    const contactsBySite = new Map<string, PersonWithDetails[]>();
    for (const c of contacts) {
      const person = personById.get(c.person_id);
      if (!c.ended_on && person) contactsBySite.set(c.site_id, [...(contactsBySite.get(c.site_id) ?? []), person]);
    }
    const list = (name: string) => vocab.filter((v) => v.list === name);
    const label = (name: string) => {
      const labels = new Map(list(name).map((v) => [v.code, v.label]));
      return (code: string | null) => (code ? (labels.get(code) ?? code) : '');
    };
    return {
      projects,
      sites,
      staff: staffOf(people),
      samplers: list('sampler_media').map((v) => v.code),
      places: list('storage_place'),
      reasons: list('not_received_reason'),
      site: (id: string | null) => (id ? siteById.get(id) : undefined),
      contactsOf: (siteId: string) => contactsBySite.get(siteId) ?? [],
      regionsOf: (projectId: string) => list('region').filter((v) => v.project_id === projectId),
      siteTypeName: (site: { site_type: string | null; project_id: string }) =>
        list('site_type').find((v) => v.code === site.site_type && v.project_id === site.project_id)?.label ?? '',
      personName: (id: string | null) => (id ? (personById.get(id)?.full_name ?? '') : ''),
      placeName: label('storage_place'),
      reasonName: label('not_received_reason'),
      usualPlace: (event: SampleEventKind) => lastPlace(event, list('storage_place')),
    };
  }, [lists]);

  const bank = useMemo<Bank | null>(
    () =>
      looked && {
        ...looked,
        me,
        mayEdit,
        scope: { projectId: looked.projects[0]?.id ?? '', year: new Date().getFullYear(), sampler: '', ...picked },
        setScope,
        chosen,
        choose,
        chooseNone,
        version,
        changed,
      },
    [looked, me, mayEdit, picked, setScope, chosen, choose, chooseNone, version, changed],
  );

  return { bank, error };
}
