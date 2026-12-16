/**
 * Pure helpers of the People app (no Supabase calls), covered by logic.test.ts.
 */
import type { HubApp, Person } from 'core/data';

/** Initials: 1 to 4 capital letters, unique across people (same rule as the database). */
export const INITIALS_PATTERN = /^[A-Z]{1,4}$/;

/** Lower-case name parts that are usually left out of initials. */
const PARTICLES = new Set(['de', 'da', 'del', 'della', 'der', 'di', 'do', 'dos', 'du', 'la', 'le', 'van', 'von', 'y']);

/** Removes accents so that "Ñúñez" matches "nunez" and gives the initial "N". */
export function stripAccents(text: string): string {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '');
}

/**
 * Suggested initials from a full name: the first letter of each part, without
 * particles, at most four ("Raimon Prats" → "RP", "Jean-Luc Picard" → "JLP").
 */
export function suggestInitials(fullName: string): string {
  const parts = stripAccents(fullName)
    .split(/[\s\-‐._]+/)
    .map((p) => p.replace(/[^A-Za-z]/g, ''))
    .filter(Boolean);
  const kept = parts.filter((p, i) => i === 0 || !PARTICLES.has(p.toLowerCase()));
  return kept
    .map((p) => p[0]!.toUpperCase())
    .join('')
    .slice(0, 4);
}

/** What the person typed in the initials box, cleaned: capitals only, no spaces or dots. */
export function normalizeInitials(input: string): string {
  return stripAccents(input).toUpperCase().replace(/[^A-Z]/g, '');
}

/** True when every word of the search appears in the person's name, initials, email, organisation or phone. */
export function matchesSearch(person: Pick<Person, 'full_name' | 'initials' | 'email' | 'affiliation' | 'phone'>, query: string): boolean {
  const words = stripAccents(query).toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return true;
  const haystack = stripAccents(
    [person.full_name, person.initials, person.email, person.affiliation, person.phone].filter(Boolean).join(' '),
  ).toLowerCase();
  return words.every((w) => haystack.includes(w));
}

/** Sort people by name, ignoring accents and case. */
export function byName(a: Pick<Person, 'full_name'>, b: Pick<Person, 'full_name'>): number {
  return a.full_name.localeCompare(b.full_name, undefined, { sensitivity: 'base' });
}

/**
 * Apps a person can hold a role in: every app of the Hub except the Hub itself and
 * apps hosted elsewhere (GAPS Globe). Apps not built yet are included so roles can
 * be given ahead of time.
 */
export function roleApps(apps: HubApp[]): HubApp[] {
  return apps
    .filter((a) => a.key !== 'hub' && !a.external_url && a.status !== 'retired')
    .sort((a, b) => a.sort_order - b.sort_order);
}

/** Problems with a person form found before saving (the database checks again). */
export function validatePerson(
  draft: { id?: string; full_name: string; initials: string; email: string },
  others: Pick<Person, 'id' | 'full_name' | 'initials' | 'email'>[],
): string[] {
  const problems: string[] = [];
  if (!draft.full_name.trim()) problems.push('Enter a name.');
  if (draft.initials && !INITIALS_PATTERN.test(draft.initials)) {
    problems.push('Initials must be 1 to 4 capital letters, like RP.');
  }
  if (draft.initials) {
    const clash = others.find((p) => p.id !== draft.id && p.initials === draft.initials);
    if (clash) problems.push(`The initials ${draft.initials} are already used by ${clash.full_name}.`);
  }
  const email = draft.email.trim().toLowerCase();
  if (email && !/^[^@\s]+@[^@\s]+$/.test(email)) problems.push('That email does not look right.');
  if (email) {
    const clash = others.find((p) => p.id !== draft.id && p.email?.toLowerCase() === email);
    if (clash) problems.push(`${clash.full_name} already has this email.`);
  }
  return problems;
}

interface DbError {
  code?: string;
  message?: string;
  details?: string | null;
}

/** Turns a database error into a sentence for lab members. */
export function friendlyError(error: unknown): string {
  const e = (error ?? {}) as DbError;
  const msg = e.message ?? String(error);
  const where = `${msg} ${e.details ?? ''}`;
  switch (e.code) {
    case 'PGRST202':
      return 'The database has not been updated for this version of the app yet. The update is applied when its pull request is merged.';
    case '23505':
      if (where.includes('initials')) return 'These initials are already used by someone else.';
      if (where.includes('email')) return 'Another person already has this email.';
      if (where.includes('user_id')) return 'That login is already linked to another person. Unlink it there first.';
      if (where.includes('vocab')) return 'That code already exists in this list.';
      return 'This would create a duplicate.';
    case '23503':
      return 'This person cannot be deleted because other records point to them (for example, records they created). Mark them as left instead.';
    case '23514':
      if (where.includes('people_initials_check')) return 'Initials must be 1 to 4 capital letters, like RP.';
      if (where.includes('people_email_check')) return 'That email does not look right.';
      return msg;
    case '42501':
      // Messages raised by the database's own rules are already plain sentences.
      return /permission denied|row-level security/i.test(msg)
        ? 'You do not have permission to do that.'
        : msg;
    default:
      return msg;
  }
}
