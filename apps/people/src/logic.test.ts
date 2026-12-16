import { describe, expect, it } from 'vitest';
import type { HubApp } from 'core/data';
import {
  friendlyError,
  matchesSearch,
  normalizeInitials,
  roleApps,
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

describe('friendlyError', () => {
  it('explains duplicate initials, emails and logins', () => {
    expect(friendlyError({ code: '23505', message: 'duplicate key value violates unique constraint "people_initials_key"' })).toBe(
      'These initials are already used by someone else.',
    );
    expect(friendlyError({ code: '23505', message: 'duplicate key value violates unique constraint "people_email_key"' })).toBe(
      'Another person already has this email.',
    );
    expect(friendlyError({ code: '23505', message: 'duplicate key value violates unique constraint "people_user_id_key"' })).toMatch(
      /already linked/,
    );
  });

  it('explains why a person cannot be deleted', () => {
    expect(friendlyError({ code: '23503', message: 'update or delete on table "people" violates foreign key' })).toMatch(
      /Mark them as left instead/,
    );
  });

  it('keeps the database rule messages and softens raw permission errors', () => {
    const rule = 'The Hub admin cannot be marked as left or lose their login. Hand over the admin role first.';
    expect(friendlyError({ code: '42501', message: rule })).toBe(rule);
    expect(friendlyError({ code: '42501', message: 'new row violates row-level security policy for table "vocab"' })).toBe(
      'You do not have permission to do that.',
    );
  });

  it('explains a database that is not updated yet', () => {
    expect(friendlyError({ code: 'PGRST202', message: 'Could not find the function public.admin_logins' })).toMatch(
      /not been updated/,
    );
  });

  it('falls back to the message', () => {
    expect(friendlyError(new Error('Network down'))).toBe('Network down');
  });
});
