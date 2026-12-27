/**
 * Pure helpers of the Sampling Sites app (no Supabase calls), covered by logic.test.ts.
 */
import { friendlyError, type ErrorRules, type Site, type VocabEntry } from 'core/data';
import type { SiteDraft } from './data';

/** Same rule as the database: AF13; three digits only from 100 on. */
export function shortCode(region: string, number: number): string {
  return `${region}${String(number).padStart(2, '0')}`;
}

/** The number after the highest one used in the region. Old numbers are never offered again. */
export function nextNumber(sites: Pick<Site, 'project_id' | 'region' | 'number'>[], projectId: string, region: string): number {
  const used = sites.filter((s) => s.project_id === projectId && s.region === region).map((s) => s.number ?? 0);
  return Math.max(0, ...used) + 1;
}

/** The entries of a list that a project uses: its own for regions and types, shared for statuses. */
export function listFor(lists: VocabEntry[], list: 'region' | 'site_type' | 'site_status', projectId: string): VocabEntry[] {
  const owner = list === 'site_status' ? null : projectId;
  return lists.filter((v) => v.list === list && v.project_id === owner);
}

export function labelOf(entries: VocabEntry[], code: string | null): string {
  return entries.find((v) => v.code === code)?.label ?? code ?? '';
}

function plain(text: string): string {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

/** True when every word of the search appears in the site's names, codes or country. */
export function matchesSearch(
  site: Pick<Site, 'name' | 'name_gmp' | 'site_code' | 'code_gmp' | 'country' | 'iso2' | 'iso3'>,
  query: string,
): boolean {
  const text = plain(
    [site.name, site.name_gmp, site.site_code, site.code_gmp, site.country, site.iso2, site.iso3].filter(Boolean).join(' '),
  );
  return plain(query).split(/\s+/).every((w) => text.includes(w));
}

/** A number typed by a person: "12,5" and "−3" work too. Null if empty, NaN if it is not a number. */
export function parseNumber(text: string): number | null {
  const t = text.trim().replace(/\u2212/g, '-').replace(',', '.');
  return t === '' ? null : Number(t);
}

/** Six decimals are about 10 cm: more is noise from conversions. */
export function roundPlace(value: number | null): number | null {
  return value === null ? null : Math.round(value * 1e6) / 1e6;
}

/** "6.5326° N, 1.4301° W" */
export function formatPosition(latitude: number, longitude: number): string {
  const part = (v: number, plus: string, minus: string) => `${Math.abs(v).toFixed(4)}° ${v < 0 ? minus : plus}`;
  return `${part(latitude, 'N', 'S')}, ${part(longitude, 'E', 'W')}`;
}

/** Problems with a site found before saving (the database checks again). */
export function validateSite(
  draft: SiteDraft,
  others: Pick<Site, 'id' | 'project_id' | 'short_code' | 'code_gmp' | 'name'>[],
  { id, usesRegions }: { id?: string; usesRegions: boolean },
): string[] {
  const problems: string[] = [];
  let code = draft.short_code;
  if (usesRegions) {
    if (!draft.region) problems.push('Choose a region.');
    else if (draft.number === null || !Number.isInteger(draft.number) || draft.number < 1 || draft.number > 9999) {
      problems.push('The site number must be a whole number from 1.');
    } else code = shortCode(draft.region, draft.number);
  } else if (!code || !/^[A-Z0-9][A-Z0-9-]*$/.test(code)) {
    problems.push('The code can have capital letters, digits and hyphens.');
  }
  const rest = others.filter((s) => s.id !== id);
  const sameCode = code && rest.find((s) => s.project_id === draft.project_id && s.short_code === code);
  if (sameCode) problems.push(`${code} is already ${sameCode.name}.`);
  const sameGmp = draft.code_gmp && rest.find((s) => s.code_gmp === draft.code_gmp);
  if (sameGmp) problems.push(`The GMP code is already used by ${sameGmp.name}.`);
  if (!draft.name) problems.push('Enter a name.');
  if (!draft.country) problems.push('Choose a country.');
  const { latitude: lat, longitude: lon, altitude_m: alt } = draft;
  if ((lat === null) !== (lon === null)) problems.push('Enter both latitude and longitude, or neither.');
  if (lat !== null && !(Math.abs(lat) <= 90)) problems.push('Latitude must be a number from -90 to 90.');
  if (lon !== null && !(Math.abs(lon) <= 180)) problems.push('Longitude must be a number from -180 to 180.');
  if (alt !== null && !(alt >= -500 && alt <= 9000)) problems.push('Altitude must be a number of metres from -500 to 9000.');
  return problems;
}

/** Wording for database errors that mean something specific in this app. */
export const SITE_RULES: ErrorRules = {
  '23505': (where) => {
    if (where.includes('sites_site_code_key')) return 'Another site already has this code.';
    if (where.includes('code_gmp')) return 'Another site already has this GMP code.';
    if (where.includes('people_email')) return 'Another person already has this email.';
    if (where.includes('site_contacts')) return 'This person is already a contact of this site.';
    if (where.includes('projects')) return 'Another project already has this code.';
    return undefined;
  },
  '23514': (where) => (where.includes('people_email_check') ? 'That email does not look right.' : undefined),
  '23503': () => 'Other records point to this one, so it cannot be deleted. Change its status instead.',
};

export function siteError(error: unknown): string {
  return friendlyError(error, SITE_RULES);
}
