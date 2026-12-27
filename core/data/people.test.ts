import { describe, expect, it } from 'vitest';
import type { Person, PersonDetails } from './models';
import { isLabKind, PERSON_COLUMNS, withDetails } from './people';

const person = (id: string) => ({ id, full_name: id, kind: 'site_contact' }) as Person;

describe('details of people', () => {
  it('never asks the table for sensitive columns', () => {
    const columns = PERSON_COLUMNS.split(', ');
    for (const hidden of ['*', 'email', 'phone', 'notes', 'user_id']) expect(columns).not.toContain(hidden);
  });

  it('adds the details that were given, and says when they were not', () => {
    const details: PersonDetails[] = [{ id: 'a', phone: '+1 555 0100', email: null, notes: null, has_login: null }];
    const [a, b] = withDetails([person('a'), person('b')], details);
    expect(a).toMatchObject({ full_name: 'a', phone: '+1 555 0100', known: true });
    expect(b).toMatchObject({ full_name: 'b', phone: null, has_login: null, known: false });
  });

  it('knows who sees every app', () => {
    expect(['lab_member', 'student', 'visitor', 'site_contact', 'partner'].filter(isLabKind)).toEqual(['lab_member', 'student']);
  });
});
