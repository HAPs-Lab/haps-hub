/**
 * Every database call of the People app. Row-level security in the database
 * decides what each person may read or change; these functions only ask.
 */
import {
  AUDIT_SELECT,
  fetchAll,
  firstSaved,
  supabase,
  updateRecord,
  type AppRole,
  type AuditEntry,
  type HubApp,
  type Person,
  type Project,
  type VocabEntry,
} from 'core/data';

export interface RoleRow {
  id: string;
  person_id: string;
  app: string;
  role: AppRole;
}

export interface LoginRow {
  user_id: string;
  email: string | null;
  created_at: string;
  last_sign_in_at: string | null;
  person_id: string | null;
  person_name: string | null;
}

export interface HubAdminRow {
  id: string;
  person_id: string;
}

/** Fields a person form can change. */
export type PersonDraft = Pick<
  Person,
  'full_name' | 'initials' | 'email' | 'kind' | 'affiliation' | 'phone' | 'active' | 'notes'
>;

function check<T>(result: { data: T | null; error: unknown }): T {
  if (result.error) throw result.error;
  return result.data as T;
}

export async function fetchPeople(): Promise<Person[]> {
  return fetchAll<Person>((from, to) =>
    supabase.from('people').select('*').order('full_name').order('id').range(from, to),
  );
}

export async function createPerson(draft: PersonDraft): Promise<Person> {
  return firstSaved(await supabase.from('people').insert(draft).select()) as Person;
}

/** `loaded` is the record the form started from: only real changes are saved, never over someone else's. */
export async function updatePerson(loaded: Person, draft: PersonDraft): Promise<Person> {
  return updateRecord('people', loaded, draft);
}

/** Admin only: for entries made by mistake. The database refuses if other records point to the person. */
export async function deletePerson(id: string): Promise<void> {
  firstSaved(await supabase.from('people').delete().eq('id', id).select('id'));
}

/** Admin only: link a login to a person (or unlink with null). */
export async function setPersonLogin(id: string, userId: string | null): Promise<void> {
  firstSaved(await supabase.from('people').update({ user_id: userId }).eq('id', id).select('id'));
}

export async function fetchApps(): Promise<HubApp[]> {
  return check(await supabase.from('apps').select('*').order('sort_order')) as HubApp[];
}

export async function fetchRoles(personId?: string): Promise<RoleRow[]> {
  let q = supabase.from('app_roles').select('id, person_id, app, role');
  if (personId) q = q.eq('person_id', personId);
  return check(await q) as RoleRow[];
}

/** Admin only: set one person's role in one app; 'none' removes it. */
export async function setRole(personId: string, app: string, role: AppRole | 'none'): Promise<void> {
  if (role === 'none') {
    check(await supabase.from('app_roles').delete().eq('person_id', personId).eq('app', app));
    return;
  }
  firstSaved(
    await supabase
      .from('app_roles')
      .upsert({ person_id: personId, app, role }, { onConflict: 'person_id,app' })
      .select('id'),
  );
}

export async function fetchHubAdmin(): Promise<HubAdminRow | null> {
  return check(await supabase.from('hub_admin').select('id, person_id').maybeSingle()) as HubAdminRow | null;
}

/** Admin only: hand the admin role to another active person with a login. */
export async function handOverAdmin(adminRowId: string, personId: string): Promise<void> {
  firstSaved(
    await supabase.from('hub_admin').update({ person_id: personId }).eq('id', adminRowId).select('id'),
  );
}

/** Admin only: every login, when it last signed in and who it belongs to. */
export async function fetchLogins(): Promise<LoginRow[]> {
  return check(await supabase.rpc('admin_logins')) as LoginRow[];
}

export async function fetchVocab(list?: string): Promise<VocabEntry[]> {
  let q = supabase.from('vocab').select('*');
  if (list) q = q.eq('list', list);
  return check(await q.order('list').order('sort_order').order('code')) as VocabEntry[];
}

export type VocabDraft = Pick<VocabEntry, 'label' | 'description' | 'sort_order' | 'active'>;

export async function createVocab(
  entry: VocabDraft & Pick<VocabEntry, 'list' | 'code' | 'project_id'>,
): Promise<void> {
  firstSaved(await supabase.from('vocab').insert(entry).select('id'));
}

export async function updateVocab(loaded: VocabEntry, draft: VocabDraft): Promise<void> {
  await updateRecord('vocab', loaded, draft);
}

export async function fetchProjects(): Promise<Pick<Project, 'id' | 'code' | 'name'>[]> {
  return check(await supabase.from('projects').select('id, code, name').order('code')) as Pick<
    Project,
    'id' | 'code' | 'name'
  >[];
}

/** History of role changes for one person (app_roles rows, which have their own ids). */
export async function fetchRoleHistory(personId: string): Promise<AuditEntry[]> {
  return check(
    await supabase
      .from('audit_log')
      .select(AUDIT_SELECT)
      .eq('table_name', 'app_roles')
      .or(`new_values->>person_id.eq.${personId},old_values->>person_id.eq.${personId}`)
      .order('changed_at', { ascending: false })
      .order('id', { ascending: false }),
  ) as AuditEntry[];
}

/** History of the admin role (who handed it to whom). */
export async function fetchAdminHistory(adminRowId: string): Promise<AuditEntry[]> {
  return check(
    await supabase
      .from('audit_log')
      .select(AUDIT_SELECT)
      .eq('table_name', 'hub_admin')
      .eq('record_id', adminRowId)
      .order('changed_at', { ascending: false })
      .order('id', { ascending: false }),
  ) as AuditEntry[];
}
