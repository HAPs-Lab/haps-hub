import { describe, expect, it } from 'vitest';
import type { AuditEntry } from 'core/data';
import { batchSummary, toBatches } from './batches';

let id = 0;
const entry = (o: Partial<AuditEntry>): AuditEntry => ({
  id: ++id,
  app: 'sites',
  table_name: 'sites',
  record_id: 'r1',
  action: 'insert',
  old_values: null,
  new_values: {},
  changed_columns: null,
  changed_by: 'maya',
  changed_at: '2026-12-23T12:00:00Z',
  review_status: 'needs_review',
  reviewed_by: null,
  reviewed_at: null,
  review_note: null,
  changed_by_person: { full_name: 'Maya', initials: 'M' },
  ...o,
});

describe('toBatches', () => {
  it('puts what one person entered in one app on one day together', () => {
    const batches = toBatches([
      entry({ record_id: 'a' }),
      entry({ record_id: 'b' }),
      entry({ record_id: 'c', changed_by: 'jonas' }),
      entry({ record_id: 'd', app: 'people', table_name: 'people' }),
      entry({ record_id: 'e', changed_at: '2026-12-25T12:00:00Z' }),
    ]);
    expect(batches.map((b) => b.records.map((r) => r.recordId))).toEqual([['a', 'b'], ['c'], ['d'], ['e']]);
  });

  it('keeps several changes to one record as one record', () => {
    const [batch] = toBatches([
      entry({ record_id: 'a' }),
      entry({ record_id: 'a', action: 'update' }),
      entry({ record_id: 'b', action: 'update' }),
    ]);
    expect(batch!.records.map((r) => [r.isNew, r.entries.length])).toEqual([
      [true, 2],
      [false, 1],
    ]);
    expect(batchSummary(batch!.records)).toBe('1 new, 1 changed');
  });
});
