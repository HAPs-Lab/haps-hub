/**
 * Pure helpers of the People app (no Supabase calls), covered by logic.test.ts.
 */
import { friendlyError, isLabKind, type AppRole, type ErrorRules, type HubApp, type PersonWithDetails } from 'core/data';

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
export function matchesSearch(person: Pick<PersonWithDetails, 'full_name' | 'initials' | 'email' | 'affiliation' | 'phone'>, query: string): boolean {
  const words = stripAccents(query).toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return true;
  const haystack = stripAccents(
    [person.full_name, person.initials, person.email, person.affiliation, person.phone].filter(Boolean).join(' '),
  ).toLowerCase();
  return words.every((w) => haystack.includes(w));
}

/** Sort people by name, ignoring accents and case. */
export function byName(a: { full_name: string }, b: { full_name: string }): number {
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

/** What a person can do in an app: their role there, or viewer for the lab, who see every app. */
export function effectiveRole(kind: string, given: AppRole | undefined): AppRole | 'none' {
  return given ?? (isLabKind(kind) ? 'viewer' : 'none');
}

/** Roles to choose from. The lab sees every app anyway, and People has no contributors. */
export function rolesFor(kind: string, app: string): (AppRole | 'none')[] {
  return [
    ...(isLabKind(kind) ? [] : (['none'] as const)),
    'viewer',
    ...(app === 'people' ? [] : (['contributor'] as const)),
    'editor',
  ];
}

/** What to store for a choice: for the lab, viewer means no role of their own. */
export function storedRole(kind: string, choice: AppRole | 'none'): AppRole | 'none' {
  return isLabKind(kind) && choice === 'viewer' ? 'none' : choice;
}

/** Problems with a person form found before saving (the database checks again). */
export function validatePerson(
  draft: { id?: string; full_name: string; initials: string; email: string },
  others: Pick<PersonWithDetails, 'id' | 'full_name' | 'initials' | 'email'>[],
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

/** Wording for database errors that mean something specific in this app. */
export const PEOPLE_RULES: ErrorRules = {
  '23505': (where) => {
    if (where.includes('initials')) return 'These initials are already used by someone else.';
    if (where.includes('email')) return 'Another person already has this email.';
    if (where.includes('user_id')) return 'That login is already linked to another person. Unlink it there first.';
    if (where.includes('vocab')) return 'That code already exists in this list.';
    return undefined;
  },
  '23503': () =>
    'This person cannot be deleted because other records point to them (for example, records they created). Mark them as left instead.',
  '23514': (where) => {
    if (where.includes('people_initials_check')) return 'Initials must be 1 to 4 capital letters, like RP.';
    if (where.includes('people_email_check')) return 'That email does not look right.';
    return undefined;
  },
};

export function peopleError(error: unknown): string {
  return friendlyError(error, PEOPLE_RULES);
}
