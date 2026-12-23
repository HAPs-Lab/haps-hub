import type { AuditEntry } from 'core/data';

/** One record with changes waiting for approval. */
export interface PendingRecord {
  key: string;
  table: string;
  recordId: string;
  isNew: boolean;
  entries: AuditEntry[];
}

/** What one person entered in one app on one day: reviewed together. */
export interface Batch {
  key: string;
  app: string;
  person: string;
  /** Date and time of the latest change. */
  date: string;
  records: PendingRecord[];
}

/** Groups the queue (oldest change first) into batches, in the same order. */
export function toBatches(entries: AuditEntry[]): Batch[] {
  const batches = new Map<string, Batch & { byRecord: Map<string, PendingRecord> }>();
  for (const e of entries) {
    const app = e.app ?? 'hub';
    const day = new Date(e.changed_at).toDateString();
    const key = [app, e.changed_by, day].join('|');
    let batch = batches.get(key);
    if (!batch) {
      const person = e.changed_by_person?.full_name ?? 'Someone';
      batch = { key, app, person, date: e.changed_at, records: [], byRecord: new Map() };
      batches.set(key, batch);
    }
    batch.date = e.changed_at;
    const recordKey = `${key}|${e.table_name}|${e.record_id}`;
    let record = batch.byRecord.get(recordKey);
    if (!record) {
      record = { key: recordKey, table: e.table_name, recordId: e.record_id, isNew: false, entries: [] };
      batch.byRecord.set(recordKey, record);
      batch.records.push(record);
    }
    record.isNew ||= e.action === 'insert';
    record.entries.push(e);
  }
  return [...batches.values()].map(({ key, app, person, date, records }) => ({ key, app, person, date, records }));
}

/** "12 new, 3 changed" */
export function batchSummary(records: PendingRecord[]): string {
  const added = records.filter((r) => r.isNew).length;
  const changed = records.length - added;
  return [added && `${added} new`, changed && `${changed} changed`].filter(Boolean).join(', ');
}
