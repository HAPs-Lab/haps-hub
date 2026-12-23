import { useCallback } from 'react';
import { useLoad as useCoreLoad, type Look } from 'core/ui';
import { Building2, MapPin, Mountain, Snowflake, Trees, Wheat } from 'core/ui/icons';
import { fetchLists, fetchProjects, fetchSites } from './data';
import { SITE_RULES } from './logic';

/** Loads data for a screen, with this app's wording for errors. */
export function useLoad<T>(load: () => Promise<T>) {
  return useCoreLoad(load, SITE_RULES);
}

/** Every site of every project, with the projects and lists they use. */
export function useSites() {
  const load = useCallback(async () => {
    const [sites, projects, lists] = await Promise.all([fetchSites(), fetchProjects(), fetchLists()]);
    return { sites, projects, lists };
  }, []);
  return useLoad(load);
}

const TYPE_LOOKS: Record<string, Look> = {
  BG: { icon: Mountain, tone: 'teal' },
  RU: { icon: Trees, tone: 'lime' },
  UR: { icon: Building2, tone: 'violet' },
  AG: { icon: Wheat, tone: 'amber' },
  PO: { icon: Snowflake, tone: 'blue' },
};

/** Icon and colour of each type of site, on cards and on the map; types added later get a neutral one. */
export function typeLook(code: string | null): Look {
  return TYPE_LOOKS[code ?? ''] ?? { icon: MapPin, tone: 'stone' };
}
