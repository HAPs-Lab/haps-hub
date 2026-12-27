import { useCallback } from 'react';
import { Notice, Skeleton, useLoad } from 'core/ui';
import { fetchEntry } from '../data';
import { BatchPage } from './BatchPage';

/** A single box, opened from the Review page: its batch with the details showing. */
export function EntryPage({ id }: { id: string }) {
  const { data, error } = useLoad(useCallback(async () => ({ entry: await fetchEntry(id) }), [id]));
  if (error) return <Notice kind="error">{error}</Notice>;
  if (!data) return <Skeleton rows={5} label="Loading the batch…" />;
  if (!data.entry) {
    return (
      <Notice>
        This entry no longer exists. <a href="#/">See the batches</a>.
      </Notice>
    );
  }
  return <BatchPage id={data.entry.batch_id} box={{ itemId: data.entry.item_id, stepId: data.entry.step_id }} />;
}
