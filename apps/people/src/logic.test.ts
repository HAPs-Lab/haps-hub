import { describe, expect, it } from 'vitest';
import type { HubApp } from 'core/data';
import {
  effectiveRole,
  matchesSearch,
  normalizeInitials,
  peopleError,
  roleApps,
  rolesFor,
  storedRole,
  suggestInitials,
  validatePerson,
} from './logic';

describe('suggestInitials', () => {
  it('takes the first letter of each part of the name', () => {
    expect(suggestInitials('Raimon Prats')).toBe('RP');
    expect(suggestInitials('Amandeep Saini')).toBe('AS');
    expect(suggestInitials('Jean-Luc Picard')).toBe('JLP');
    expect(suggestInitials('raimon.m.prats')).toBe('RMP');
  });

  it('drops accents and particles, keeps at most four letters', () => {
    expect(suggestInitials('Élodie Ñúñez')).toBe('EN');
    expect(suggestInitials('Ana de la Cruz')).toBe('AC');
    expect(suggestInitials('Ludwig van Beethoven')).toBe('LB');
    expect(suggestInitials('A B C D E F')).toBe('ABCD');
    expect(suggestInitials('   ')).toBe('');
  });
});

describe('normalizeInitials', () => {
  it('keeps capital letters only', () => {
    expect(normalizeInitials('r.p.')).toBe('RP');
    expect(normalizeInitials(' cr ')).toBe('CR');
    expect(normalizeInitials('é1')).toBe('E');
  });
});

describe('matchesSearch', () => {
  const person = {
    full_name: 'Raimon Prats',
    initials: 'RP',
    email: 'rp@example.org',
    affiliation: 'Environment and Climate Change Canada',
    phone: null,
  };

  it('matches every word anywhere, ignoring case and accents', () => {
    expect(matchesSearch(person, '')).toBe(true);
    expect(matchesSearch(person, 'raimón')).toBe(true);
    expect(matchesSearch(person, 'prats climate')).toBe(true);
    expect(matchesSearch(person, 'rp')).toBe(true);
    expect(matchesSearch(person, 'prats toronto')).toBe(false);
  });
});

describe('validatePerson', () => {
  const others = [
    { id: '1', full_name: 'Raimon Prats', initials: 'RP', email: 'rp@example.org' },
    { id: '2', full_name: 'Site Operator', initials: null, email: null },
  ];

  it('accepts a good new person', () => {
    expect(validatePerson({ full_name: 'New Student', initials: 'NS', email: '' }, others)).toEqual([]);
  });

  it('names who already has the initials or the email', () => {
    expect(validatePerson({ full_name: 'Rita P', initials: 'RP', email: 'RP@example.org' }, others)).toEqual([
      'The initials RP are already used by Raimon Prats.',
      'Raimon Prats already has this email.',
    ]);
  });

  it('lets a person keep their own initials and email', () => {
    expect(validatePerson({ id: '1', full_name: 'Raimon Prats', initials: 'RP', email: 'rp@example.org' }, others)).toEqual([]);
  });

  it('flags a missing name, bad initials and a bad email', () => {
    expect(validatePerson({ full_name: ' ', initials: 'ABCDE', email: 'nope' }, others)).toEqual([
      'Enter a name.',
      'Initials must be 1 to 4 capital letters, like RP.',
      'That email does not look right.',
    ]);
  });
});

describe('roleApps', () => {
  const app = (key: string, extra: Partial<HubApp> = {}) =>
    ({ key, name: key, external_url: null, status: 'live', sort_order: 0, ...extra }) as HubApp;

  it('leaves out the Hub, external and retired apps, in tile order', () => {
    const apps = [
      app('sites', { sort_order: 20, status: 'planned' }),
      app('hub'),
      app('gaps-globe', { external_url: 'https://example.org' }),
      app('people', { sort_order: 10 }),
      app('old', { status: 'retired' }),
    ];
    expect(roleApps(apps).map((a) => a.key)).toEqual(['people', 'sites']);
  });
});

describe('roles by kind of person', () => {
  it('makes lab members and students viewers of every app', () => {
    expect(effectiveRole('lab_member', undefined)).toBe('viewer');
    expect(effectiveRole('student', 'contributor')).toBe('contributor');
    expect(effectiveRole('visitor', undefined)).toBe('none');
    expect(effectiveRole('partner', 'viewer')).toBe('viewer');
  });

  it('offers no "None" to the lab, and no contributors in People', () => {
    expect(rolesFor('student', 'sites')).toEqual(['viewer', 'contributor', 'editor']);
    expect(rolesFor('visitor', 'sites')).toEqual(['none', 'viewer', 'contributor', 'editor']);
    expect(rolesFor('lab_member', 'people')).toEqual(['viewer', 'editor']);
  });

  it('stores no role for what the lab sees anyway', () => {
    expect(storedRole('student', 'viewer')).toBe('none');
    expect(storedRole('student', 'editor')).toBe('editor');
    expect(storedRole('visitor', 'viewer')).toBe('viewer');
  });
});

describe('peopleError', () => {
  it('explains duplicate initials, emails and logins', () => {
    expect(peopleError({ code: '23505', message: 'duplicate key value violates unique constraint "people_initials_key"' })).toBe(
      'These initials are already used by someone else.',
    );
    expect(peopleError({ code: '23505', message: 'duplicate key value violates unique constraint "people_email_key"' })).toBe(
      'Another person already has this email.',
    );
    expect(peopleError({ code: '23505', message: 'duplicate key value violates unique constraint "people_user_id_key"' })).toMatch(
      /already linked/,
    );
  });

  it('explains why a person cannot be deleted', () => {
    expect(peopleError({ code: '23503', message: 'update or delete on table "people" violates foreign key' })).toMatch(
      /Mark them as left instead/,
    );
  });

  it('keeps the database rule messages and softens raw permission errors', () => {
    const rule = 'The Hub admin cannot be marked as left or lose their login. Hand over the admin role first.';
    expect(peopleError({ code: '42501', message: rule })).toBe(rule);
    expect(peopleError({ code: '42501', message: 'new row violates row-level security policy for table "vocab"' })).toBe(
      'You do not have permission to do that.',
    );
  });

  it('explains a database that is not updated yet', () => {
    expect(peopleError({ code: 'PGRST202', message: 'Could not find the function public.admin_logins' })).toMatch(
      /not been updated/,
    );
  });

  it('falls back to the message', () => {
    expect(peopleError(new Error('Network down'))).toBe('Network down');
  });
});
