import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  approveReview,
  fetchReviewQueue,
  rollbackRecord,
  type AuditEntry,
} from 'core/data';
import { ChangeList, HistoryPanel, Notice } from 'core/ui';

interface RecordGroup {
  key: string;
  table: string;
  recordId: string;
  label: string;
  entries: AuditEntry[];
}

function recordLabel(e: AuditEntry): string {
  const v = (e.new_values ?? e.old_values ?? {}) as Record<string, unknown>;
  const name = v.code ?? v.full_name ?? v.name ?? v.label ?? v.key;
  return name ? String(name) : e.record_id;
}

/** Admin only: every change to a locked record that still needs approval. */
export function ReviewPage() {
  const [entries, setEntries] = useState<AuditEntry[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);

  const load = useCallback(() => {
    fetchReviewQueue()
      .then(setEntries)
      .catch((e: Error) => setError(e.message));
  }, []);
  useEffect(load, [load]);

  const groups = useMemo(() => {
    const map = new Map<string, RecordGroup>();
    for (const e of entries ?? []) {
      const key = `${e.table_name}:${e.record_id}`;
      const g = map.get(key) ?? {
        key,
        table: e.table_name,
        recordId: e.record_id,
        label: recordLabel(e),
        entries: [],
      };
      g.entries.push(e);
      map.set(key, g);
    }
    return [...map.values()];
  }, [entries]);

  async function run(action: () => Promise<void>) {
    setError(null);
    try {
      await action();
      load();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <div className="hh-stack">
      <div>
        <h1>Review</h1>
        <p className="hh-muted">
          Edits to locked records are already saved and visible. Approve them to clear the
          &ldquo;Needs review&rdquo; marker, or roll a change back.
        </p>
      </div>
      {error && <Notice kind="error">{error}</Notice>}
      {!entries && !error && <p className="hh-muted">Loading…</p>}
      {entries && groups.length === 0 && <Notice kind="success">Nothing waiting for review.</Notice>}
      {groups.map((g) => (
        <section key={g.key} className="hh-card hh-stack">
          <div className="hh-row">
            <h2 style={{ margin: 0 }}>{g.label}</h2>
            <span className="hh-chip">{g.table}</span>
            <span className="hh-chip hh-chip--review">
              {g.entries.length} change{g.entries.length > 1 ? 's' : ''} to review
            </span>
          </div>
          <ol className="hh-history">
            {g.entries.map((e) => (
              <li key={e.id} className="hh-history__item hh-history__item--review">
                <div className="hh-row">
                  <strong>{e.changed_by_person?.full_name ?? 'Unknown'}</strong>
                  <span className="hh-small hh-muted">{new Date(e.changed_at).toLocaleString()}</span>
                  <button
                    className="hh-button hh-button--danger"
                    onClick={() => {
                      if (window.confirm('Undo this change? The record goes back to how it was before it.'))
                        void run(() => rollbackRecord(e.id, 'before'));
                    }}
                  >
                    Roll back this change
                  </button>
                </div>
                <ChangeList entry={e} />
              </li>
            ))}
          </ol>
          <div className="hh-row">
            <button
              className="hh-button hh-button--primary"
              onClick={() => void run(() => approveReview(g.table, g.recordId))}
            >
              Approve all changes
            </button>
            <button className="hh-button" onClick={() => setOpen(open === g.key ? null : g.key)}>
              {open === g.key ? 'Hide full history' : 'Show full history'}
            </button>
          </div>
          {open === g.key && <HistoryPanel table={g.table} recordId={g.recordId} />}
        </section>
      ))}
    </div>
  );
}
