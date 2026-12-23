/**
 * Every database call of the Sampling Sites app. Row-level security in the database
 * decides what each person may read or change; these functions only ask.
 */
import {
  fetchAll,
  firstSaved,
  supabase,
  updateRecord,
  type Person,
  type Project,
  type Site,
  type SiteContact,
  type VocabEntry,
} from 'core/data';

/** Fields of a site that people fill in; the database builds the site code. */
export type SiteDraft = Omit<
  Site,
  'id' | 'site_code' | 'short_code' | 'needs_review' | 'created_at' | 'created_by' | 'updated_at' | 'updated_by'
> & {
  /** Only for projects without regions; otherwise built from region and number. */
  short_code?: string;
};

export type ProjectDraft = Pick<
  Project,
  'code' | 'name' | 'kind' | 'start_year' | 'lead_person_id' | 'description' | 'active'
>;

export type ContactDraft = Pick<SiteContact, 'started_on' | 'ended_on' | 'notes'>;

function check<T>(result: { data: T | null; error: unknown }): T {
  if (result.error) throw result.error;
  return result.data as T;
}

/** Networks first, then other projects, oldest first. */
export async function fetchProjects(): Promise<Project[]> {
  const projects = check(await supabase.from('projects').select('*').order('start_year').order('code')) as Project[];
  return projects.sort((a, b) => Number(b.kind === 'network') - Number(a.kind === 'network'));
}

export async function fetchSites(): Promise<Site[]> {
  return fetchAll<Site>((from, to) =>
    supabase.from('sites').select('*').order('site_code').order('id').range(from, to),
  );
}

/** Regions, site types and statuses, in the order of the lists. */
export async function fetchLists(): Promise<VocabEntry[]> {
  return check(
    await supabase
      .from('vocab')
      .select('*')
      .in('list', ['region', 'site_type', 'site_status'])
      .order('list')
      .order('sort_order')
      .order('code'),
  ) as VocabEntry[];
}

export async function createSite(draft: SiteDraft): Promise<Site> {
  return firstSaved(await supabase.from('sites').insert(draft).select()) as Site;
}

/** All of them in one statement, so either every site is added or none. */
export async function createSites(drafts: SiteDraft[]): Promise<void> {
  const rows = check(await supabase.from('sites').insert(drafts).select('id')) as { id: string }[];
  if (rows.length !== drafts.length) throw new Error(`${rows.length} of ${drafts.length} sites were saved.`);
}

/** `loaded` is the record the form started from: only real changes are saved, never over someone else's. */
export async function updateSite(loaded: Site, draft: SiteDraft): Promise<Site> {
  return updateRecord('sites', loaded, draft);
}

/** Admin only: for sites added by mistake. Refused if other records (samples) point to it. */
export async function deleteSite(id: string): Promise<void> {
  firstSaved(await supabase.from('sites').delete().eq('id', id).select('id'));
}

export async function fetchPeople(): Promise<Person[]> {
  return fetchAll<Person>((from, to) =>
    supabase.from('people').select('*').order('full_name').order('id').range(from, to),
  );
}

export async function fetchContacts(siteId: string): Promise<SiteContact[]> {
  return check(await supabase.from('site_contacts').select('*').eq('site_id', siteId).order('created_at')) as SiteContact[];
}

export async function fetchContact(id: string): Promise<SiteContact | null> {
  return check(await supabase.from('site_contacts').select('*').eq('id', id).maybeSingle()) as SiteContact | null;
}

/** Adds a person of the kind "Site contact"; anyone who may add sites may do this. */
export async function createContactPerson(
  person: Pick<Person, 'full_name' | 'affiliation' | 'phone' | 'email'>,
): Promise<Person> {
  return firstSaved(await supabase.from('people').insert({ ...person, kind: 'site_contact' }).select()) as Person;
}

export async function createContact(siteId: string, personId: string, draft: ContactDraft): Promise<void> {
  firstSaved(await supabase.from('site_contacts').insert({ ...draft, site_id: siteId, person_id: personId }).select('id'));
}

export async function updateContact(loaded: SiteContact, draft: ContactDraft): Promise<void> {
  await updateRecord('site_contacts', loaded, draft);
}

/** Admin only: for contacts added by mistake; others set the last day. */
export async function deleteContact(id: string): Promise<void> {
  firstSaved(await supabase.from('site_contacts').delete().eq('id', id).select('id'));
}

export async function createProject(draft: ProjectDraft): Promise<Project> {
  return firstSaved(await supabase.from('projects').insert(draft).select()) as Project;
}

export async function updateProject(loaded: Project, draft: ProjectDraft): Promise<Project> {
  return updateRecord('projects', loaded, draft);
}

/** Admin only: gives a project its own copy of another project's regions and site types. */
export async function copyLists(entries: VocabEntry[], projectId: string): Promise<void> {
  const copies = entries.map(({ list, code, label, description, sort_order }) => ({
    list,
    code,
    label,
    description,
    sort_order,
    project_id: projectId,
  }));
  firstSaved(await supabase.from('vocab').insert(copies).select('id'));
}
