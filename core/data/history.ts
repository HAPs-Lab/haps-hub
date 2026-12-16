import { supabase } from './supabase';
import type { AuditEntry } from './models';

/** Columns maintained by the database itself; hidden from change lists. */
const BOOKKEEPING = new Set(['updated_at', 'updated_by', 'created_at', 'created_by']);

export interface FieldChange {
  column: string;
  before: unknown;
  after: unknown;
}

/** The fields that differ between two versions of a record, in a stable order. */
export function diffValues(
  before: Record<string, unknown> | null,
  after: Record<string, unknown> | null,
): FieldChange[] {
  const keys = new Set([...Object.keys(before ?? {}), ...Object.keys(after ?? {})]);
  const changes: FieldChange[] = [];
  for (const column of [...keys].sort()) {
    if (BOOKKEEPING.has(column) || column === 'id') continue;
    const a = before?.[column] ?? null;
    const b = after?.[column] ?? null;
    if (JSON.stringify(a) !== JSON.stringify(b)) changes.push({ column, before: a, after: b });
  }
  return changes;
}

export function formatValue(value: unknown): string {
  if (value === null || value === undefined || value === '') return '(empty)';
  if (typeof value === 'boolean') return value ? 'yes' : 'no';
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

const AUDIT_SELECT =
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

/** Every change still waiting for the admin, oldest first. */
export async function fetchReviewQueue(): Promise<AuditEntry[]> {
  const { data, error } = await supabase
    .from('audit_log')
    .select(AUDIT_SELECT)
    .eq('review_status', 'needs_review')
    .order('changed_at', { ascending: true })
    .order('id', { ascending: true });
  if (error) throw error;
  return (data ?? []) as AuditEntry[];
}

/** Admin only: accept every pending change on one record and clear its marker. */
export async function approveReview(table: string, recordId: string, note?: string) {
  const { error } = await supabase.rpc('approve_review', {
    p_table: table,
    p_record_id: recordId,
    p_note: note ?? null,
  });
  if (error) throw error;
}

/**
 * Admin only: put a record back to how it was before ('before') or right after
 * ('after') the given change. The rollback is itself saved in the history.
 */
export async function rollbackRecord(auditId: number, to: 'before' | 'after', note?: string) {
  const { error } = await supabase.rpc('rollback_record', {
    p_audit_id: auditId,
    p_to: to,
    p_note: note ?? null,
  });
  if (error) throw error;
}
