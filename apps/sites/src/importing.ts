/** Checks the rows of a spreadsheet of sites before they are added. Pure, covered by importing.test.ts. */
import type { Project, Site, VocabEntry } from 'core/data';
import { cellNumber, cellText, type CheckedRow, type ImportField, type ImportRow } from 'core/import';
import type { SiteDraft } from './data';
import { labelOf, listFor, roundPlace, shortCode, validateSite } from './logic';
import { findCountry, guessZone, zoneOptions, type ZoneLookup } from './place';

export const SITE_FIELDS: ImportField[] = [
  { key: 'project', label: 'Network or project', titles: ['sitenetwork', 'network', 'project', 'siteproject'], required: true },
  { key: 'code', label: 'Site code', titles: ['sitecodeeccc', 'sitecode', 'codeeccc', 'code'] },
  { key: 'region', label: 'Region', titles: ['siteregion', 'region'] },
  { key: 'number', label: 'Number', titles: ['sitenumber', 'number'] },
  { key: 'name', label: 'Name', titles: ['sitenameeccc', 'sitename', 'nameeccc', 'name'], required: true },
  { key: 'code_gmp', label: 'GMP code', titles: ['sitecodegmp', 'codegmp', 'gmpcode'] },
  { key: 'name_gmp', label: 'GMP name', titles: ['sitenamegmp', 'namegmp', 'gmpname'] },
  { key: 'country', label: 'Country', titles: ['sitecountry', 'country', 'sitecountrycodeiso2', 'iso2'], required: true },
  { key: 'site_type', label: 'Type', titles: ['sitetype', 'type'] },
  { key: 'status', label: 'Status', titles: ['sitestatus', 'status'] },
  { key: 'latitude', label: 'Latitude', titles: ['sitelatitude', 'latitude', 'lat'] },
  { key: 'longitude', label: 'Longitude', titles: ['sitelongitude', 'longitude', 'long', 'lon'] },
  { key: 'altitude_m', label: 'Altitude (m)', titles: ['sitealtitude', 'altitude', 'altitudem', 'elevation'] },
  { key: 'time_zone', label: 'Time zone', titles: ['sitetimezone', 'timezone'] },
  { key: 'notes', label: 'Notes', titles: ['sitenotes', 'notes', 'comments'] },
];

export interface SiteContext {
  projects: Project[];
  sites: Site[];
  lists: VocabEntry[];
  lookup: ZoneLookup;
}

/** The code of a list entry, from its code or its name in the spreadsheet. */
function codeIn(entries: VocabEntry[], text: string): string | undefined {
  const t = text.toLowerCase();
  return entries.find((v) => v.active && (v.code.toLowerCase() === t || v.label.toLowerCase() === t))?.code;
}

export function checkSites(rows: ImportRow[], choices: Record<number, string>, ctx: SiteContext): CheckedRow<SiteDraft>[] {
  const existing = new Map(ctx.sites.map((s) => [s.site_code, s]));
  const seen = new Map<string, number>();
  const seenGmp = new Map<string, number>();
  return rows.map((row) => checkSite(row, choices[row.line], ctx, existing, seen, seenGmp));
}

function checkSite(
  { line, values }: ImportRow,
  choice: string | undefined,
  { projects, sites, lists, lookup }: SiteContext,
  existing: Map<string, Site>,
  seen: Map<string, number>,
  seenGmp: Map<string, number>,
): CheckedRow<SiteDraft> {
  const text = (key: string) => cellText(values[key]);
  const problems: string[] = [];
  const notes: string[] = [];
  const givenCode = text('code');

  const project = projects.find((p) => p.code.toLowerCase() === text('project').toLowerCase());
  if (!project) {
    const name = text('project');
    return {
      line,
      title: [givenCode, text('name')].filter(Boolean).join(' ') || `Row ${line}`,
      problems: [name ? `There is no project "${name}" in the Hub. Add it first.` : 'The project is empty.'],
      notes,
      details: [],
    };
  }
  const regions = listFor(lists, 'region', project.id);
  const types = listFor(lists, 'site_type', project.id);
  const statuses = listFor(lists, 'site_status', project.id);

  /** The code of a listed value, or a problem if the list does not have it. */
  function listed(key: string, entries: VocabEntry[], what: string): string | null {
    const value = text(key);
    if (!value) return null;
    const code = codeIn(entries, value);
    if (!code) problems.push(`"${value}" is not a ${what} of ${project!.code}.`);
    return code ?? null;
  }
  function number(key: string, what: string): number | null {
    const value = cellNumber(values[key]);
    if (Number.isNaN(value)) problems.push(`${what} is not a number: "${text(key)}".`);
    return Number.isNaN(value) ? null : value;
  }

  const country = findCountry(text('country'));
  if (text('country') && !country) problems.push(`Unknown country: "${text('country')}".`);
  const latitude = roundPlace(number('latitude', 'Latitude'));
  const longitude = roundPlace(number('longitude', 'Longitude'));
  const usesRegions = regions.length > 0;
  const prefix = `${project.code}_`;

  const draft: SiteDraft = {
    project_id: project.id,
    region: listed('region', regions, 'region'),
    number: number('number', 'The site number'),
    name: text('name'),
    code_gmp: text('code_gmp') || null,
    name_gmp: text('name_gmp') || null,
    country: country?.name ?? '',
    iso2: country?.iso2 ?? null,
    iso3: country?.iso3 ?? null,
    latitude,
    longitude,
    altitude_m: number('altitude_m', 'Altitude'),
    site_type: listed('site_type', types, 'site type'),
    status: listed('status', statuses, 'status') ?? 'active',
    time_zone: null,
    notes: text('notes') || null,
  };
  if (!usesRegions) {
    draft.short_code = givenCode.startsWith(prefix) ? givenCode.slice(prefix.length) : givenCode;
  }

  // Everything but the codes already in the Hub: those rows are skipped, not wrong.
  if (problems.length === 0) problems.push(...validateSite(draft, [], { usesRegions }));

  const built = usesRegions
    ? draft.region && draft.number !== null && `${prefix}${shortCode(draft.region, draft.number)}`
    : draft.short_code && `${prefix}${draft.short_code}`;
  if (built && usesRegions && givenCode && givenCode !== built) {
    problems.push(`The code says ${givenCode}, but region and number make ${built}.`);
  }
  const exists = !!built && existing.has(built);
  if (built && !exists) {
    if (seen.has(built)) problems.push(`${built} is also in row ${seen.get(built)}.`);
    else seen.set(built, line);
    if (draft.code_gmp) {
      const other = sites.find((s) => s.code_gmp === draft.code_gmp);
      if (other) problems.push(`The GMP code ${draft.code_gmp} is already used by ${other.site_code}.`);
      if (seenGmp.has(draft.code_gmp)) problems.push(`The GMP code ${draft.code_gmp} is also in row ${seenGmp.get(draft.code_gmp)}.`);
      else seenGmp.set(draft.code_gmp, line);
    }
  }

  let picker: CheckedRow<SiteDraft>['choice'];
  if (problems.length === 0) {
    const guess = latitude !== null && longitude !== null ? guessZone(lookup, latitude, longitude, country) : null;
    draft.time_zone = choice || text('time_zone') || guess?.zone || null;
    if (!text('time_zone') && guess?.instead) {
      notes.push(`The coordinates give ${guess.instead}, which is not in ${country!.name}. Using ${draft.time_zone}.`);
    }
    if (!draft.time_zone) notes.push('No coordinates, so no time zone.');
    const { own, others } = zoneOptions(country);
    picker = {
      label: 'Time zone',
      value: draft.time_zone ?? '',
      options: [...new Set([...(draft.time_zone ? [draft.time_zone] : ['']), ...own, ...others])],
    };
  }

  const place = (v: number | null) => (v === null ? '' : String(v));
  return {
    line,
    title: [built || givenCode, draft.name].filter(Boolean).join(' ') || `Row ${line}`,
    meta: [draft.country, labelOf(types, draft.site_type), draft.time_zone].filter(Boolean).join(' · '),
    record: problems.length === 0 ? draft : undefined,
    exists,
    problems: exists ? [] : problems,
    notes: exists ? [] : notes,
    choice: exists ? undefined : picker,
    details: [
      ['GMP code', draft.code_gmp ?? ''],
      ['GMP name', draft.name_gmp ?? ''],
      ['country', [draft.country, draft.iso2, draft.iso3].filter(Boolean).join(', ')],
      ['region', labelOf(regions, draft.region)],
      ['type', labelOf(types, draft.site_type)],
      ['status', labelOf(statuses, draft.status)],
      ['latitude', place(latitude)],
      ['longitude', place(longitude)],
      ['altitude', draft.altitude_m === null ? '' : `${draft.altitude_m} m`],
      ['time zone', draft.time_zone ?? ''],
      ['notes', draft.notes ?? ''],
    ],
  };
}
