/**
 * Every database call of the People app. Row-level security in the database
 * decides what each person may read or change; these functions only ask.
 */
import { useCallback, useEffect, useState } from 'react';
import {
  supabase,
  type AppRole,
  type AuditEntry,
  type HubApp,
  type Person,
  type Project,
  type VocabEntry,
} from 'core/data';
import { friendlyError } from './logic';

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

/** An update that row-level security silently skipped comes back with no rows. */
function checkSaved<T>(result: { data: T[] | null; error: unknown }): T {
  const rows = check(result);
  if (!rows || rows.length === 0) {
    throw new Error('Nothing was saved. You may not have permission to change this record.');
  }
  return rows[0]!;
}

export async function fetchPeople(): Promise<Person[]> {
  return check(await supabase.from('people').select('*').order('full_name')) as Person[];
}

export async function fetchPerson(id: string): Promise<Person | null> {
  return check(await supabase.from('people').select('*').eq('id', id).maybeSingle()) as Person | null;
}

export async function createPerson(draft: PersonDraft): Promise<Person> {
  return checkSaved(await supabase.from('people').insert(draft).select()) as Person;
}

export async function updatePerson(id: string, draft: Partial<PersonDraft>): Promise<Person> {
  return checkSaved(await supabase.from('people').update(draft).eq('id', id).select()) as Person;
}

/** Admin only: for entries made by mistake. The database refuses if other records point to the person. */
export async function deletePerson(id: string): Promise<void> {
  checkSaved(await supabase.from('people').delete().eq('id', id).select('id'));
}

/** Admin only: link a login to a person (or unlink with null). */
export async function setPersonLogin(id: string, userId: string | null): Promise<void> {
  checkSaved(await supabase.from('people').update({ user_id: userId }).eq('id', id).select('id'));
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
  checkSaved(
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
  checkSaved(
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
  checkSaved(await supabase.from('vocab').insert(entry).select('id'));
}

export async function updateVocab(id: string, draft: VocabDraft): Promise<void> {
  checkSaved(await supabase.from('vocab').update(draft).eq('id', id).select('id'));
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
      .select('*, changed_by_person:people!audit_log_changed_by_fkey(full_name, initials)')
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
      .select('*, changed_by_person:people!audit_log_changed_by_fkey(full_name, initials)')
      .eq('table_name', 'hub_admin')
      .eq('record_id', adminRowId)
      .order('changed_at', { ascending: false })
      .order('id', { ascending: false }),
  ) as AuditEntry[];
}

/**
 * Loads data for a screen. `load` must be stable (wrap it in useCallback).
 * `reload()` fetches again and keeps showing the old data meanwhile.
 */
export function useLoad<T>(load: () => Promise<T>) {
  const [state, setState] = useState<{ data: T | null; error: string | null }>({ data: null, error: null });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let alive = true;
    load().then(
      (data) => alive && setState({ data, error: null }),
      (e: unknown) => alive && setState((s) => ({ data: s.data, error: friendlyError(e) })),
    );
    return () => {
      alive = false;
    };
  }, [load, tick]);
  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { ...state, reload };
}
