import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../auth/context';
import {
  diffValues,
  fetchHistory,
  formatValue,
  rollbackRecord,
} from '../data/history';
import type { AuditEntry } from '../data/models';
import { Notice } from './Feedback';

const ACTION_LABEL = { insert: 'Created', update: 'Edited', delete: 'Deleted' } as const;
const REVIEW_LABEL = {
  not_needed: null,
  needs_review: 'Needs review',
  approved: 'Approved',
  rolled_back: 'Rolled back',
} as const;

/** Every change to one record: who, when, old and new values. */
export function HistoryPanel({ table, recordId }: { table: string; recordId: string }) {
  const { access } = useAuth();
  const [entries, setEntries] = useState<AuditEntry[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    fetchHistory(table, recordId)
      .then(setEntries)
      .catch((e: Error) => setError(e.message));
  }, [table, recordId]);

  useEffect(load, [load]);

  async function restore(entry: AuditEntry) {
    if (!window.confirm('Restore the record to how it was right after this change?')) return;
    try {
      await rollbackRecord(entry.id, 'after');
      load();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  if (error) return <Notice kind="error">{error}</Notice>;
  if (!entries) return <p className="hh-muted">Loading history…</p>;
  if (entries.length === 0) return <p className="hh-muted">No changes recorded yet.</p>;

  return (
    <ol className="hh-history">
      {entries.map((e) => {
        const review = REVIEW_LABEL[e.review_status];
        const who = e.changed_by_person?.full_name ?? 'System';
        return (
          <li
            key={e.id}
            className={`hh-history__item${e.review_status === 'needs_review' ? ' hh-history__item--review' : ''}`}
          >
            <div className="hh-row">
              <strong>{ACTION_LABEL[e.action]}</strong>
              <span className="hh-muted hh-small">
                by {who}, {new Date(e.changed_at).toLocaleString()}
              </span>
              {review && (
                <span className={`hh-chip${e.review_status === 'needs_review' ? ' hh-chip--review' : ''}`}>
                  {review}
                </span>
              )}
              {access?.is_admin && e.action !== 'delete' && (
                <button className="hh-button hh-button--link" onClick={() => void restore(e)}>
                  Restore this version
                </button>
              )}
            </div>
            <ChangeList entry={e} />
          </li>
        );
      })}
    </ol>
  );
}

export function ChangeList({ entry }: { entry: AuditEntry }) {
  const changes = diffValues(entry.old_values, entry.new_values);
  if (changes.length === 0) return null;
  return (
    <dl className="hh-diff">
      {changes.map((c) => (
        <div key={c.column}>
          <dt>{c.column}</dt>
          <dd>
            {entry.action !== 'insert' && <del>{formatValue(c.before)}</del>}
            {entry.action === 'update' && ' → '}
            {entry.action !== 'delete' && <ins>{formatValue(c.after)}</ins>}
          </dd>
        </div>
      ))}
    </dl>
  );
}
