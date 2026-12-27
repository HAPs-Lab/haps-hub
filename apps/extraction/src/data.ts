/**
 * Every database call of the Extraction Tracker. Row-level security in the database decides
 * what each person may read or change; these functions only ask.
 */
import {
  fetchAll,
  fetchPeople,
  firstSaved,
  supabase,
  updateRecord,
  type BatchEntry,
  type BatchSample,
  type ExtractionBatch,
  type Person,
  type Procedure,
  type Project,
  type SampleRow,
  type Site,
  type Standard,
  type VocabEntry,
} from 'core/data';
import { payload, type Answer, type Waiting } from './queue';

function check<T>(result: { data: T | null; error: unknown }): T {
  if (result.error) throw result.error;
  return result.data as T;
}

/** What the app knows of a standard: enough to pick a vial. */
export type LabStandard = Pick<Standard, 'id' | 'code' | 'name' | 'standard_role' | 'vials' | 'empty_vials' | 'prepared_on'>;
export type LabPerson = Pick<Person, 'id' | 'full_name' | 'initials' | 'kind' | 'active'>;
export interface LastVial {
  step_name: string;
  standard_id: string;
  vial: number | null;
}

export interface Lists {
  projects: Project[];
  procedures: Procedure[];
  standards: LabStandard[];
  people: LabPerson[];
  vocab: VocabEntry[];
  lastVials: LastVial[];
}

export interface BatchData {
  batches: ExtractionBatch[];
  items: BatchSample[];
  entries: BatchEntry[];
}

/** Lists that the screens need besides the batches. */
export async function fetchLists(): Promise<Lists> {
  const [projects, procedures, standards, people, vocab, lastVials] = await Promise.all([
    supabase.from('projects').select('*').order('start_year').order('code').then((r) => check(r) as Project[]),
    supabase.from('procedures').select('*').order('title').order('code').then((r) => check(r) as Procedure[]),
    fetchAll<LabStandard>((from, to) =>
      supabase.from('standards').select('id, code, name, standard_role, vials, empty_vials, prepared_on').order('id').range(from, to),
    ),
    fetchPeople(),
    supabase.from('vocab').select('*').in('list', ['sampler_media', 'standard_role']).order('sort_order').order('code').then((r) => check(r) as VocabEntry[]),
    fetchAll<LastVial>((from, to) => supabase.from('last_vials').select('step_name, standard_id, vial').order('step_name').range(from, to)),
  ]);
  // Only what is needed to say who did something: it is kept on the device.
  const names = people.map(({ id, full_name, initials, kind, active }) => ({ id, full_name, initials, kind, active }));
  return { projects, procedures, standards, people: names, vocab, lastVials };
}

async function withContents(batches: ExtractionBatch[]): Promise<BatchData> {
  const ids = batches.map((b) => b.id);
  if (!ids.length) return { batches, items: [], entries: [] };
  const [items, entries] = await Promise.all([
    fetchAll<BatchSample>((from, to) => supabase.from('batch_samples').select('*').in('batch_id', ids).order('position').order('id').range(from, to)),
    fetchAll<BatchEntry>((from, to) => supabase.from('batch_entries').select('*').in('batch_id', ids).order('id').range(from, to)),
  ]);
  return { batches, items, entries };
}

export async function fetchOpenBatches(): Promise<BatchData> {
  return withContents(check(await supabase.from('extraction_batches').select('*').is('finished_on', null).order('started_on', { ascending: false }).order('batch_code')) as ExtractionBatch[]);
}

export async function fetchBatch(id: string): Promise<BatchData> {
  return withContents(check(await supabase.from('extraction_batches').select('*').eq('id', id)) as ExtractionBatch[]);
}

/** A finished batch as it shows in the list. */
export type FinishedBatch = Pick<ExtractionBatch, 'id' | 'batch_code' | 'sampler' | 'year' | 'started_on' | 'finished_on' | 'procedure_id' | 'needs_review'> & {
  items: Pick<BatchSample, 'batch_id' | 'kind' | 'sample_code' | 'site_name'>[];
};

export async function fetchFinished(): Promise<FinishedBatch[]> {
  const [batches, items] = await Promise.all([
    fetchAll<ExtractionBatch>((from, to) =>
      supabase
        .from('extraction_batches')
        .select('id, batch_code, sampler, year, started_on, finished_on, procedure_id, needs_review')
        .gte('finished_on', '1990-01-01')
        .order('finished_on', { ascending: false })
        .order('id')
        .range(from, to),
    ),
    fetchAll<BatchSample>((from, to) => supabase.from('batch_samples').select('batch_id, kind, sample_code, site_name').order('id').range(from, to)),
  ]);
  const byBatch = new Map<string, BatchSample[]>();
  for (const i of items) byBatch.set(i.batch_id, [...(byBatch.get(i.batch_id) ?? []), i]);
  return batches.map((b) => ({ ...b, items: byBatch.get(b.id) ?? [] }));
}

/** Sends what waits. The answers are in the same order. */
export async function sendEntries(waiting: Waiting[]): Promise<Answer[]> {
  return check(await supabase.rpc('save_entries', { p_entries: waiting.map(payload) })) as Answer[];
}

/** Samples of a network, year and sampler that are in no batch yet, with their site. */
export type FreeSample = Pick<SampleRow, 'id' | 'sample_code' | 'kind' | 'quarter' | 'replicate' | 'status' | 'site_id'> & { short_code: string; site_name: string };

export async function fetchFreeSamples(projectId: string, year: number, sampler: string): Promise<FreeSample[]> {
  const [samples, taken, sites] = await Promise.all([
    fetchAll<SampleRow>((from, to) =>
      supabase
        .from('sample_status')
        .select('id, sample_code, kind, quarter, replicate, status, site_id')
        .eq('project_id', projectId)
        .eq('year', year)
        .eq('sampler', sampler)
        .neq('kind', 'lab_blank')
        .order('sample_code')
        .range(from, to),
    ),
    fetchAll<BatchSample>((from, to) =>
      supabase.from('batch_samples').select('sample_id').eq('project_id', projectId).eq('year', year).eq('sampler', sampler).order('id').range(from, to),
    ),
    fetchAll<Site>((from, to) => supabase.from('sites').select('id, short_code, name').eq('project_id', projectId).order('id').range(from, to)),
  ]);
  const used = new Set(taken.map((t) => t.sample_id));
  const site = new Map(sites.map((s) => [s.id, s]));
  return samples
    .filter((s) => !used.has(s.id))
    .map((s) => ({ ...s, short_code: site.get(s.site_id ?? '')?.short_code ?? '', site_name: site.get(s.site_id ?? '')?.name ?? '' }));
}

export interface NewBatch {
  id: string;
  projectId: string;
  procedureId: string;
  year: number;
  startedOn: string;
  samples: string[];
  blanks: number;
}

export async function startBatch(b: NewBatch): Promise<void> {
  check(
    await supabase.rpc('start_batch', {
      p_id: b.id, p_project: b.projectId, p_procedure: b.procedureId, p_year: b.year, p_started_on: b.startedOn, p_samples: b.samples, p_blanks: b.blanks,
    }),
  );
}

export async function changeSamples(batchId: string, change: { add?: string[]; blanks?: number; remove?: string[] }): Promise<void> {
  check(
    await supabase.rpc('change_batch_samples', { p_batch: batchId, p_add: change.add ?? [], p_blanks: change.blanks ?? 0, p_remove: change.remove ?? [] }),
  );
}

export async function deleteBatch(id: string): Promise<void> {
  check(await supabase.rpc('delete_batch', { p_batch: id }));
}

export type BatchChange = Partial<Pick<ExtractionBatch, 'started_on' | 'finished_on' | 'steps' | 'notes'>>;
export const updateBatch = (loaded: ExtractionBatch, change: BatchChange) => updateRecord<ExtractionBatch>('extraction_batches', loaded, change);

export type ProcedureFields = Pick<Procedure, 'code' | 'title' | 'sampler' | 'parts' | 'steps' | 'active'>;
export const updateProcedure = (loaded: Procedure, change: Partial<ProcedureFields>) => updateRecord<Procedure>('procedures', loaded, change);

export async function addProcedures(procedures: Omit<ProcedureFields, 'active'>[]): Promise<Procedure[]> {
  const result = await supabase.from('procedures').insert(procedures).select('*');
  firstSaved(result);
  return result.data as Procedure[];
}

export async function deleteProcedure(id: string): Promise<void> {
  firstSaved(await supabase.from('procedures').delete().eq('id', id).select('id'));
}

/** The batch of a box, for links from the Review page. */
export async function fetchEntry(id: string): Promise<BatchEntry | null> {
  return check(await supabase.from('batch_entries').select('*').eq('id', id).maybeSingle()) as BatchEntry | null;
}
