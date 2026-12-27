import type { Person, PersonDetails } from './models';
import { fetchAll } from './paging';
import { firstSaved, updateRecord } from './save';
import { supabase } from './supabase';

/**
 * Columns of people that every member may read. The database refuses the others (and so
 * `select('*')`): details come from people_details(), for those who may see them.
 */
export const PERSON_COLUMNS =
  'id, full_name, initials, kind, affiliation, active, needs_review, created_at, created_by, updated_at, updated_by';

/** Someone with their details; all empty, and `known` false, for those who may not see them. */
export type PersonWithDetails = Person & PersonDetails & { known: boolean };

const NO_DETAILS: Omit<PersonDetails, 'id'> = { email: null, phone: null, notes: null, has_login: null };

/** Lab members and students see every app without a role (private.is_lab_person). */
export function isLabKind(kind: string): boolean {
  return kind === 'lab_member' || kind === 'student';
}

/** Everyone, by name. */
export async function fetchPeople(): Promise<Person[]> {
  return fetchAll<Person>((from, to) =>
    supabase.from('people').select(PERSON_COLUMNS).order('full_name').order('id').range(from, to),
  );
}

export function withDetails(people: Person[], details: PersonDetails[]): PersonWithDetails[] {
  const byId = new Map(details.map((d) => [d.id, d]));
  return people.map((p) => ({ ...NO_DETAILS, ...p, ...byId.get(p.id), known: byId.has(p.id) }));
}

/** Everyone, with the phone, email and more of those whose details this person may see. */
export async function fetchPeopleWithDetails(): Promise<PersonWithDetails[]> {
  const [people, details] = await Promise.all([
    fetchPeople(),
    fetchAll<PersonDetails>((from, to) => supabase.rpc('people_details').order('id').range(from, to)),
  ]);
  return withDetails(people, details);
}

/** Fields of a person that the apps write. */
export type PersonFields = Pick<
  PersonWithDetails,
  'full_name' | 'initials' | 'email' | 'kind' | 'affiliation' | 'phone' | 'active' | 'notes'
>;

export async function createPerson(fields: Partial<PersonFields>): Promise<PersonWithDetails> {
  const saved = firstSaved(await supabase.from('people').insert(fields).select(PERSON_COLUMNS)) as unknown as Person;
  return { ...NO_DETAILS, ...fields, ...saved, known: true };
}

/** `loaded` is the record the form started from: only real changes are saved, never over someone else's. */
export async function updatePerson(loaded: PersonWithDetails, fields: Partial<PersonFields>): Promise<PersonWithDetails> {
  return { ...loaded, ...fields, ...(await updateRecord<Person>('people', loaded, fields, PERSON_COLUMNS)) };
}
