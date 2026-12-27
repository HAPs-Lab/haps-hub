/**
 * Every database call of the Sample Bank. Row-level security in the database decides
 * what each person may read or change; these functions only ask.
 */
import {
  fetchAll,
  firstSaved,
  supabase,
  updateRecord,
  type Person,
  type Project,
  type Sample,
  type SampleEvent,
  type SampleEventKind,
  type SampleRow,
  type Site,
  type SiteContact,
  type VocabEntry,
} from 'core/data';
import type { NewSample } from './logic';

function check<T>(result: { data: T | null; error: unknown }): T {
  if (result.error) throw result.error;
  return result.data as T;
}

/** What the screens need besides the samples themselves; changes seldom. */
export async function fetchLists() {
  const [projects, sites, contacts, people, vocab] = await Promise.all([
    supabase.from('projects').select('*').order('start_year').order('code').then((r) => check(r) as Project[]),
    fetchAll<Site>((from, to) => supabase.from('sites').select('*').order('site_code').order('id').range(from, to)),
    fetchAll<SiteContact>((from, to) => supabase.from('site_contacts').select('*').order('id').range(from, to)),
    fetchAll<Person>((from, to) => supabase.from('people').select('*').order('full_name').order('id').range(from, to)),
    supabase
      .from('vocab')
      .select('*')
      .in('list', ['sampler_media', 'storage_place', 'not_received_reason', 'region', 'site_type'])
      .order('sort_order')
      .order('code')
      .then((r) => check(r) as VocabEntry[]),
  ]);
  return { projects, sites, contacts, people, vocab };
}

/** Samples with their status, by columns that must have these values. */
async function fetchRows(where: Partial<Record<keyof SampleRow, string | number>>): Promise<SampleRow[]> {
  return fetchAll<SampleRow>((from, to) => {
    let q = supabase.from('sample_status').select('*');
    for (const [column, value] of Object.entries(where)) q = q.eq(column, value);
    return q.order('id').range(from, to);
  });
}

export const fetchYear = (projectId: string, year: number) => fetchRows({ project_id: projectId, year });
export const fetchOfSite = (siteId: string) => fetchRows({ site_id: siteId });
export const fetchEverySample = () => fetchRows({});

export async function fetchSample(id: string): Promise<SampleRow | null> {
  return check(await supabase.from('sample_status').select('*').eq('id', id).maybeSingle()) as SampleRow | null;
}

export async function fetchEvents(sampleId: string): Promise<SampleEvent[]> {
  return check(await supabase.from('sample_events').select('*').eq('sample_id', sampleId).order('seq')) as SampleEvent[];
}

export async function fetchEvent(id: string): Promise<SampleEvent | null> {
  return check(await supabase.from('sample_events').select('*').eq('id', id).maybeSingle()) as SampleEvent | null;
}

/** Fields of a sample that people change. The database builds the code from the first ones. */
export type SampleChange = Partial<
  Pick<Sample, 'kind' | 'year' | 'quarter' | 'sampler' | 'replicate' | 'deployed_on' | 'deployed_time' | 'retrieved_on' | 'retrieved_time' | 'notes'>
>;

/** `loaded` is the record as shown: only real changes are saved, never over someone else's. */
export async function updateSample(loaded: Sample, change: SampleChange): Promise<Sample> {
  return updateRecord<Sample>('samples', loaded, change);
}

/** All of them in one statement, so either every sample is added or none. */
export async function addSamples(samples: NewSample[]): Promise<string[]> {
  const result = await supabase.from('samples').insert(samples).select('id');
  firstSaved(result);
  return (result.data as { id: string }[]).map((s) => s.id);
}

/** Admin only: for samples added by mistake; their events go with them. */
export async function deleteSample(id: string): Promise<void> {
  firstSaved(await supabase.from('samples').delete().eq('id', id).select('id'));
}

export interface EventDraft {
  event: SampleEventKind;
  happened_on: string | null;
  person_id: string | null;
  place: string | null;
  reason: string | null;
  detail: string | null;
}

/** The same event for many samples: all or none. Returns the keys, so that it can be undone. */
export async function addEvents(sampleIds: string[], draft: EventDraft): Promise<string[]> {
  const result = await supabase
    .from('sample_events')
    .insert(sampleIds.map((sample_id) => ({ ...draft, sample_id })))
    .select('id');
  firstSaved(result);
  return (result.data as { id: string }[]).map((e) => e.id);
}

export async function updateEvent(loaded: SampleEvent, change: Partial<Omit<EventDraft, 'event'> & Pick<SampleEvent, 'removed'>>): Promise<SampleEvent> {
  return updateRecord<SampleEvent>('sample_events', loaded, change);
}

/** One sample of a parcel: an expected one (`id`), or one that nobody expected. */
export type ParcelItem = ({ id: string; updated_at: string } | NewSample) &
  Pick<Sample, 'deployed_on' | 'deployed_time' | 'retrieved_on' | 'retrieved_time' | 'notes'> & {
    event: 'received' | 'not_received';
    place: string | null;
    reason: string | null;
    detail: string | null;
  };

/** Everything or nothing. Fails if somebody else recorded one of the samples meanwhile. */
export async function saveParcel(items: ParcelItem[], on: string | null): Promise<{ added: string[]; events: string[] }> {
  return check(await supabase.rpc('save_parcel', { p_items: items, p_on: on })) as { added: string[]; events: string[] };
}

/** Did it arrive? Null: not known, as before anybody answered. */
export type Answer = 'received' | 'not_received';
export const isAnswer = (x: string): x is Answer => x === 'received' || x === 'not_received';

/** Corrects the answer. Returns the keys of the one taken back and the new one; `again` when it is an earlier arrival that came back. */
export async function changeAnswer(row: SampleRow, draft: EventDraft | null, again: boolean): Promise<{ removed: string | null; added: string | null; again?: true }> {
  return check(
    await supabase.rpc('change_answer', {
      p_sample: row.id,
      p_was: row.status,
      p_answer: draft?.event ?? null,
      p_on: draft?.happened_on ?? null,
      p_person: draft?.person_id ?? null,
      p_place: draft?.place ?? null,
      p_reason: draft?.reason ?? null,
      p_detail: draft?.detail ?? null,
      p_again: again,
    }),
  ) as { removed: string | null; added: string | null; again?: true };
}

export interface Undo {
  /** Events to take back. */
  events?: string[];
  /** Events that were taken back, to restore. */
  restored?: string[];
  /** Values of samples to put back. */
  samples?: ({ id: string } & SampleChange)[];
  /** Samples to remove again. */
  added?: string[];
}

export async function takeBack({ events = [], samples = [], added = [], restored = [] }: Undo): Promise<void> {
  check(await supabase.rpc('take_back', { p_events: events, p_samples: samples, p_added: added, p_restored: restored }));
}
