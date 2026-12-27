import { fetchAll } from './paging';
import type { LinkedNames } from './linked';
import { supabase } from './supabase';
import type { AuditEntry } from './models';
import { isStepPart, movedSteps, readableExtraction } from './extraction';
import { SAMPLE_EVENT_LABELS, type SampleEventKind } from './samples';
import { isRecipePart, readableValues, recipePartLabel } from './standards';

/** Columns maintained by the database itself; hidden from change lists. */
const BOOKKEEPING = new Set(['updated_at', 'updated_by', 'created_at', 'created_by', 'needs_review', 'seq', 'step_id']);

export interface FieldChange {
  column: string;
  before: unknown;
  after: unknown;
}

const EXTRACTION = ['steps', 'step_id'];
const readable = (values: Record<string, unknown> | null) =>
  values && EXTRACTION.some((c) => c in values) ? readableExtraction(values) : readableValues(values);

/** The fields that differ between two versions of a record, in a stable order. */
export function diffValues(
  old: Record<string, unknown> | null,
  now: Record<string, unknown> | null,
): FieldChange[] {
  const before = readable(old);
  const after = readable(now);
  const keys = new Set([...Object.keys(before ?? {}), ...Object.keys(after ?? {})]);
  const changes: FieldChange[] = [];
  for (const column of [...keys].sort()) {
    if (BOOKKEEPING.has(column) || column === 'id') continue;
    const a = before?.[column] ?? null;
    const b = after?.[column] ?? null;
    if (JSON.stringify(a) !== JSON.stringify(b)) changes.push({ column, before: a, after: b });
  }
  const moved = movedSteps(old?.steps, now?.steps);
  if (moved) changes.push({ column: 'steps_order', ...moved });
  return changes;
}

/** Column names that read better in other words; the rest are tidied ("start_year" → "start year"). */
const FIELD_LABELS: Record<string, string> = {
  full_name: 'name',
  affiliation: 'organisation',
  user_id: 'login',
  sort_order: 'order',
  altitude_m: 'altitude',
  code_gmp: 'GMP code',
  name_gmp: 'GMP name',
  started_on: 'from',
  ended_on: 'until',
  removed: 'taken off',
  cas: 'CAS',
  molecular_weight_g_mol: 'molecular weight',
  compound_class: 'class',
  standard_role: 'use',
  prepared_by: 'made by',
  prepared_on: 'made on',
  happened_on: 'day',
  place: 'freezer',
  replicate: 'letter',
  sample_code: 'code',
  batch_code: 'code',
  steps_order: 'order of the steps',
  finished_on: 'finished',
  volume_ul: 'volume (µL)',
  done_on: 'day',
  method: 'ASE method',
  not_kept: 'value not kept',
  deployed_on: 'deployed',
  deployed_time: 'time deployed',
  retrieved_on: 'retrieved',
  retrieved_time: 'time retrieved',
};

export function fieldLabel(column: string, names: LinkedNames = {}): string {
  if (isRecipePart(column)) return recipePartLabel(column, names);
  if (isStepPart(column)) return 'step';
  return FIELD_LABELS[column] ?? column.replace(/_id$/, '').replace(/_/g, ' ');
}

/** "name, phone and 2 more": what these changes touched, in words. */
export function changedFieldNames(entries: Pick<AuditEntry, 'old_values' | 'new_values'>[]): string {
  const names = [
    ...new Set(entries.flatMap((e) => diffValues(e.old_values, e.new_values).map((c) => (isRecipePart(c.column) ? 'recipe' : isStepPart(c.column) ? 'steps' : fieldLabel(c.column))))),
  ];
  return names.length > 3 ? `${names.slice(0, 2).join(', ')} and ${names.length - 2} more` : names.join(', ');
}

/**
 * What to call a record, from its values. A record that only links others (a site's
 * contact) is called after them, if their names are given.
 */
export function recordName(values: Record<string, unknown> | null, names: LinkedNames = {}): string {
  const v = values ?? {};
  if (v.site_code) return `${String(v.site_code)} ${String(v.name ?? '')}`.trim();
  if (v.sample_code) return String(v.sample_code);
  if (v.batch_code) return String(v.batch_code);
  // A box of a batch sheet: "GAPS_AF91_Q2_2026_PUF, Recovery mix".
  if (v.step_id) return [names[String(v.item_id)], names[`step:${String(v.batch_id)}:${String(v.step_id)}`] ?? 'Step'].filter(Boolean).join(', ');
  if ('steps' in v) return `${String(v.title)} (${String(v.code)})`;
  // An event of a sample: "GAPS_AF91_Q2_2026_PUF, received".
  if (v.sample_id) return [names[String(v.sample_id)] ?? 'Sample', SAMPLE_EVENT_LABELS[v.event as SampleEventKind]?.toLowerCase()].filter(Boolean).join(', ');
  // A curve has no code: its day tells it apart from others with the same name.
  if ('levels' in v) return [v.name, v.prepared_on && `(${String(v.prepared_on)})`].filter(Boolean).join(' ');
  if ('recipe' in v) return `${String(v.code)} ${String(v.name ?? '')}`.trim();
  if (v.project_id && v.year) {
    const quarter = v.quarter ? `Q${String(v.quarter)}` : 'comment';
    return [names[String(v.project_id)], v.year, quarter, v.sampler].filter(Boolean).join(' ');
  }
  const name = v.code ?? v.full_name ?? v.name ?? v.label ?? v.key;
  if (name) return String(name);
  const linked = [v.person_id, v.site_id].map((key) => names[String(key)]).filter(Boolean);
  return linked.join(', ') || 'Record';
}

const UUID = /^[0-9a-f]{8}-[0-9a-f-]{27}$/i;

/** A stored value as people would say it. Internal keys are never shown. */
export function formatValue(value: unknown, names: LinkedNames = {}): string {
  if (value === null || value === undefined || value === '') return 'empty';
  if (typeof value === 'boolean') return value ? 'yes' : 'no';
  if (typeof value === 'object') return JSON.stringify(value);
  const text = String(value);
  if (UUID.test(text)) return names[text] ?? 'linked';
  return /^[a-z]+(_[a-z]+)+$/.test(text) ? text.replace(/_/g, ' ') : text;
}

export const AUDIT_SELECT =
  '*, changed_by_person:people!audit_log_changed_by_fkey(full_name, initials)';

/** Full history of one record, newest first. */
export async function fetchHistory(table: string, recordId: string): Promise<AuditEntry[]> {
  const { data, error } = await supabase
    .from('audit_log')
    .select(AUDIT_SELECT)
    .eq('table_name', table)
    .eq('record_id', recordId)
    .order('changed_at', { ascending: false })
    .order('id', { ascending: false });
  if (error) throw error;
  return (data ?? []) as AuditEntry[];
}

/** Changes waiting for approval in the given apps, oldest first. */
export async function fetchReviewQueue(apps: 'all' | string[]): Promise<AuditEntry[]> {
  return fetchAll<AuditEntry>((from, to) => {
    let q = supabase.from('audit_log').select(AUDIT_SELECT).eq('review_status', 'needs_review');
    if (apps !== 'all') q = q.in('app', apps);
    return q.order('id').range(from, to);
  });
}

/** How many changes wait for approval in the given apps. */
export async function countReviewQueue(apps: 'all' | string[]): Promise<number> {
  let q = supabase
    .from('audit_log')
    .select('id', { count: 'exact', head: true })
    .eq('review_status', 'needs_review');
  if (apps !== 'all') q = q.in('app', apps);
  const { count, error } = await q;
  if (error) throw error;
  return count ?? 0;
}

/** The changes to one record that wait for approval, oldest first. */
export async function fetchPending(table: string, recordId: string): Promise<AuditEntry[]> {
  const { data, error } = await supabase
    .from('audit_log')
    .select(AUDIT_SELECT)
    .eq('table_name', table)
    .eq('record_id', recordId)
    .eq('review_status', 'needs_review')
    .order('id');
  if (error) throw error;
  return (data ?? []) as AuditEntry[];
}

/** Error code when denying would also undo changes the reviewer did not pick. */
export const CHANGED_AGAIN = 'HH409';

/** Editors: accept these changes. Anything newer stays pending. Returns how many. */
export async function approveChanges(ids: number[]): Promise<number> {
  const { data, error } = await supabase.rpc('approve_changes', { p_audit_ids: ids });
  if (error) throw error;
  return data as number;
}

/**
 * Editors: refuse these changes. Records go back to how they were; new ones are
 * removed. Fails with CHANGED_AGAIN if that would undo newer changes, unless `force`.
 */
export async function denyChanges(ids: number[], force = false): Promise<number> {
  const { data, error } = await supabase.rpc('deny_changes', { p_audit_ids: ids, p_force: force });
  if (error) throw error;
  return data as number;
}

/**
 * Editors: put a record back to how it was before ('before') or right after
 * ('after') the given change. Later changes to the record are undone with it. The
 * rollback is itself saved in the history.
 */
export async function rollbackRecord(auditId: number, to: 'before' | 'after', note?: string) {
  const { error } = await supabase.rpc('rollback_record', {
    p_audit_id: auditId,
    p_to: to,
    p_note: note ?? null,
  });
  if (error) throw error;
}
