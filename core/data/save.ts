import { supabase } from './supabase';

/** Only the fields of `draft` that differ from the record it started from. */
export function changedFields<T extends object>(record: T, draft: Partial<T>): Partial<T> {
  return Object.fromEntries(
    Object.entries(draft).filter(([k, v]) => JSON.stringify(v ?? null) !== JSON.stringify(record[k as keyof T] ?? null)),
  ) as Partial<T>;
}

/** Returned rows are the proof of saving: row-level security skips rows without an error. */
export function firstSaved<T>(result: { data: T[] | null; error: unknown }): T {
  if (result.error) throw result.error;
  const row = result.data?.[0];
  if (!row) throw new Error('Nothing was saved. You may not have permission to change this record.');
  return row;
}

/**
 * Saves the fields that changed, and only if nobody else changed the record since it
 * was loaded, so two people editing at once never overwrite each other silently.
 */
export async function updateRecord<T extends { id: string; updated_at: string }>(
  table: string,
  loaded: T,
  draft: Partial<T>,
  /** Columns to give back, for tables where not every column can be read. */
  columns = '*',
): Promise<T> {
  const patch = changedFields(loaded, draft);
  if (Object.keys(patch).length === 0) return loaded;
  const result = await supabase
    .from(table)
    .update(patch as Record<string, unknown>)
    .eq('id', loaded.id)
    .eq('updated_at', loaded.updated_at)
    .select(columns);
  if (!result.error && result.data?.length === 0) {
    const { data: now } = await supabase.from(table).select('updated_at').eq('id', loaded.id).maybeSingle();
    if (now && now.updated_at !== loaded.updated_at) {
      throw new Error('Someone else changed this record while you were editing. Reload the page to see their changes, then make yours again.');
    }
  }
  return firstSaved(result as unknown as { data: T[] | null; error: unknown });
}
