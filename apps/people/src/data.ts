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
  canView,
  type Access,
  type AppRole,
  type AuditEntry,
  type HubApp,
  type CalibrationCurve,
  type PersonFields,
  type Project,
  type Site,
  type Standard,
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
export type PersonDraft = PersonFields;

function check<T>(result: { data: T | null; error: unknown }): T {
  if (result.error) throw result.error;
  return result.data as T;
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

/** Admin only: set one person's role in these apps, all or none of them; 'none' removes it. */
export async function setRole(personId: string, apps: string[], role: AppRole | 'none'): Promise<void> {
  if (role === 'none') {
    check(await supabase.from('app_roles').delete().eq('person_id', personId).in('app', apps));
    return;
  }
  firstSaved(
    await supabase
      .from('app_roles')
      .upsert(apps.map((app) => ({ person_id: personId, app, role })), { onConflict: 'person_id,app' })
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

/** What a person has to do with in other apps, of those the signed-in person can open. */
export interface Elsewhere {
  sites: { id: string; code: string; until: string | null }[];
  projects: Pick<Project, 'id' | 'code'>[];
  standards: Pick<Standard, 'id' | 'code'>[];
  curves: Pick<CalibrationCurve, 'id' | 'name' | 'prepared_on'>[];
}

export async function fetchElsewhere(personId: string, access: Access | null): Promise<Elsewhere> {
  const seesSites = canView(access, 'sites');
  const seesStandards = canView(access, 'standards');
  async function contactOf(): Promise<Elsewhere['sites']> {
    const contacts = check(await supabase.from('site_contacts').select('site_id, ended_on').eq('person_id', personId)) as {
      site_id: string;
      ended_on: string | null;
    }[];
    if (!contacts.length) return [];
    const ids = [...new Set(contacts.map((c) => c.site_id))];
    const sites = check(await supabase.from('sites').select('id, site_code').in('id', ids).order('site_code')) as Pick<Site, 'id' | 'site_code'>[];
    return sites.map((s) => {
      const times = contacts.filter((c) => c.site_id === s.id).map((c) => c.ended_on);
      // Someone who came back is a contact now.
      return { id: s.id, code: s.site_code, until: times.includes(null) ? null : times.sort().at(-1)! };
    });
  }
  const [sites, projects, standards, curves] = await Promise.all([
    seesSites ? contactOf() : [],
    seesSites
      ? supabase.from('projects').select('id, code').eq('lead_person_id', personId).order('code').then((r) => check(r) as Elsewhere['projects'])
      : [],
    seesStandards
      ? fetchAll<Elsewhere['standards'][number]>((from, to) =>
          supabase.from('standards').select('id, code').eq('prepared_by', personId).order('number', { ascending: false }).order('id').range(from, to),
        )
      : [],
    seesStandards
      ? fetchAll<Elsewhere['curves'][number]>((from, to) =>
          supabase.from('calibration_curves').select('id, name, prepared_on').eq('prepared_by', personId).order('prepared_on', { ascending: false }).order('id').range(from, to),
        )
      : [],
  ]);
  return { sites, projects, standards, curves };
}
