/** While developing, every app has its own local server (see README.md). */
const DEV_PORTS: Record<string, number> = { hub: 5173, people: 5174, sites: 5175, calendar: 5176, standards: 5177, 'sample-bank': 5178, extraction: 5179 };

/** Where an app lives: its own server while developing, /haps-hub/<path>/ on the site. */
export function appUrl(key: string, path = key): string {
  if (import.meta.env.DEV && DEV_PORTS[key]) return `http://localhost:${DEV_PORTS[key]}/`;
  return key === 'hub' ? '/haps-hub/' : `/haps-hub/${path}/`;
}

export const HUB_HREF = appUrl('hub');

/** Pages other apps link to, by table; and a few that show something else about a record. */
const RECORD_PAGES: Record<string, (id: string) => string> = {
  people: (id) => `${appUrl('people')}#/person/${id}`,
  sites: (id) => `${appUrl('sites')}#/site/${id}`,
  site_contacts: (id) => `${appUrl('sites')}#/contact/${id}`,
  calendar_entries: (id) => `${appUrl('calendar')}#/entry/${id}`,
  calendar_notes: (id) => `${appUrl('calendar')}#/note/${id}`,
  standards: (id) => `${appUrl('standards')}#/standard/${id}`,
  chemicals: (id) => `${appUrl('standards')}#/chemical/${id}`,
  calibration_curves: (id) => `${appUrl('standards')}#/curve/${id}`,
  samples: (id) => `${appUrl('sample-bank')}#/sample/${id}`,
  sample_events: (id) => `${appUrl('sample-bank')}#/event/${id}`,
  procedures: (id) => `${appUrl('extraction')}#/procedure/${id}`,
  extraction_batches: (id) => `${appUrl('extraction')}#/batch/${id}`,
  batch_entries: (id) => `${appUrl('extraction')}#/entry/${id}`,
  /** The samples of a site. */
  site_samples: (id) => `${appUrl('sample-bank')}#/site/${id}`,
  projects: (id) => `${appUrl('sites')}#/project/${id}`,
};

export function recordUrl(table: string, id: string): string | undefined {
  return RECORD_PAGES[table]?.(id);
}
