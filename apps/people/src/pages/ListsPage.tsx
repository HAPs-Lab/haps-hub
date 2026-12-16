import { useCallback, useMemo, useState, type FormEvent } from 'react';
import type { VocabEntry } from 'core/data';
import { HistoryPanel, Notice } from 'core/ui';
import { createVocab, fetchProjects, fetchVocab, updateVocab, useLoad } from '../data';
import { friendlyError } from '../logic';

/** Readable list names: "site_type" → "Site type". */
function listTitle(list: string): string {
  const s = list.replace(/_/g, ' ');
  return s.charAt(0).toUpperCase() + s.slice(1);
}

interface Group {
  key: string;
  list: string;
  projectId: string | null;
  projectCode: string | null;
  entries: VocabEntry[];
}

/** Admin only: the controlled lists every app picks values from. */
export function ListsPage() {
  const load = useCallback(async () => {
    const [vocab, projects] = await Promise.all([fetchVocab(), fetchProjects()]);
    return { vocab, projects };
  }, []);
  const { data, error, reload } = useLoad(load);

  const groups = useMemo(() => {
    if (!data) return [];
    const codes = new Map(data.projects.map((p) => [p.id, p.code]));
    const map = new Map<string, Group>();
    for (const v of data.vocab) {
      const key = `${v.list}:${v.project_id ?? ''}`;
      const g = map.get(key) ?? {
        key,
        list: v.list,
        projectId: v.project_id,
        projectCode: v.project_id ? (codes.get(v.project_id) ?? '?') : null,
        entries: [],
      };
      g.entries.push(v);
      map.set(key, g);
    }
    return [...map.values()].sort(
      (a, b) => a.list.localeCompare(b.list) || (a.projectCode ?? '').localeCompare(b.projectCode ?? ''),
    );
  }, [data]);

  return (
    <div className="hh-stack">
      <div>
        <h1>Lists</h1>
        <p className="hh-muted">
          The controlled lists the apps pick values from. Change a label, description or order, add an entry, or
          retire one (untick Active) so it can no longer be picked; records that already use it keep it. A stored
          code cannot be changed, because records use it. New lists arrive with the app that needs them.
        </p>
      </div>
      {groups.length > 0 && (
        <nav className="hh-row hh-small" aria-label="Lists on this page">
          {groups.map((g) => (
            <a key={g.key} href={`#/lists`} onClick={(e) => {
              e.preventDefault();
              document.getElementById(`list-${g.key}`)?.scrollIntoView({ behavior: 'smooth' });
            }}>
              {listTitle(g.list)}
              {g.projectCode ? ` (${g.projectCode})` : ''}
            </a>
          ))}
        </nav>
      )}
      {error && <Notice kind="error">{error}</Notice>}
      {!data && !error && <p className="hh-muted">Loading lists…</p>}
      {groups.map((g) => (
        <section key={g.key} id={`list-${g.key}`} className="hh-card hh-stack">
          <div className="hh-row">
            <h2 style={{ margin: 0 }}>{listTitle(g.list)}</h2>
            <span className="hh-chip hh-mono">{g.list}</span>
            {g.projectCode && <span className="hh-chip">Only for {g.projectCode}</span>}
          </div>
          <div className="hh-table-wrap">
            <table className="hh-table pp-vocab">
              <thead>
                <tr>
                  <th scope="col">Code</th>
                  <th scope="col">Label</th>
                  <th scope="col">Description</th>
                  <th scope="col">Order</th>
                  <th scope="col">Active</th>
                  <th scope="col">
                    <span className="hh-visually-hidden">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {g.entries.map((v) => (
                  <VocabRow key={`${v.id}:${v.updated_at}`} entry={v} onSaved={reload} />
                ))}
              </tbody>
            </table>
          </div>
          <AddEntry group={g} onSaved={reload} />
        </section>
      ))}
    </div>
  );
}

function VocabRow({ entry, onSaved }: { entry: VocabEntry; onSaved: () => void }) {
  const [label, setLabel] = useState(entry.label);
  const [description, setDescription] = useState(entry.description ?? '');
  const [order, setOrder] = useState(String(entry.sort_order));
  const [active, setActive] = useState(entry.active);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showHistory, setShowHistory] = useState(false);

  const dirty =
    label !== entry.label ||
    description !== (entry.description ?? '') ||
    order !== String(entry.sort_order) ||
    active !== entry.active;

  async function save() {
    if (!label.trim()) {
      setError('Enter a label.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await updateVocab(entry.id, {
        label: label.trim(),
        description: description.trim() || null,
        sort_order: Number.parseInt(order, 10) || 0,
        active,
      });
      onSaved();
    } catch (e) {
      setError(friendlyError(e));
      setBusy(false);
    }
  }

  const name = `${entry.list} ${entry.code}`;
  return (
    <>
      <tr className={entry.active ? undefined : 'pp-vocab__retired'}>
        <td className="hh-mono">{entry.code}</td>
        <td>
          <input aria-label={`Label of ${name}`} value={label} onChange={(e) => setLabel(e.target.value)} />
        </td>
        <td>
          <input
            aria-label={`Description of ${name}`}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </td>
        <td>
          <input
            aria-label={`Order of ${name}`}
            className="pp-vocab__order"
            type="number"
            step={10}
            value={order}
            onChange={(e) => setOrder(e.target.value)}
          />
        </td>
        <td>
          <input
            type="checkbox"
            aria-label={`${name} is active`}
            checked={active}
            onChange={(e) => setActive(e.target.checked)}
          />
        </td>
        <td>
          <div className="hh-row">
            <button className="hh-button hh-button--primary" disabled={!dirty || busy} onClick={() => void save()}>
              {busy ? 'Saving…' : 'Save'}
            </button>
            <button className="hh-button hh-button--link" onClick={() => setShowHistory(!showHistory)}>
              {showHistory ? 'Hide history' : 'History'}
            </button>
          </div>
        </td>
      </tr>
      {(error || showHistory) && (
        <tr>
          <td colSpan={6}>
            {error && <Notice kind="error">{error}</Notice>}
            {showHistory && <HistoryPanel table="vocab" recordId={entry.id} />}
          </td>
        </tr>
      )}
    </>
  );
}

function AddEntry({ group, onSaved }: { group: Group; onSaved: () => void }) {
  const nextOrder = Math.max(0, ...group.entries.map((e) => e.sort_order)) + 10;
  const [code, setCode] = useState('');
  const [label, setLabel] = useState('');
  const [description, setDescription] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const id = `add-${group.key}`;

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!code.trim() || !label.trim()) {
      setError('Enter both a code and a label.');
      return;
    }
    if (group.entries.some((v) => v.code === code.trim())) {
      setError(`The code ${code.trim()} is already in this list.`);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await createVocab({
        list: group.list,
        project_id: group.projectId,
        code: code.trim(),
        label: label.trim(),
        description: description.trim() || null,
        sort_order: nextOrder,
        active: true,
      });
      setCode('');
      setLabel('');
      setDescription('');
      onSaved();
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="pp-add" onSubmit={onSubmit}>
      <h3 className="hh-small" style={{ margin: 0 }}>
        Add an entry to {listTitle(group.list)}
        {group.projectCode ? ` (${group.projectCode})` : ''}
      </h3>
      <div className="hh-row pp-add__fields">
        <div className="hh-field">
          <label htmlFor={`${id}-code`}>Code</label>
          <input id={`${id}-code`} className="hh-mono" value={code} onChange={(e) => setCode(e.target.value)} />
        </div>
        <div className="hh-field">
          <label htmlFor={`${id}-label`}>Label</label>
          <input id={`${id}-label`} value={label} onChange={(e) => setLabel(e.target.value)} />
        </div>
        <div className="hh-field pp-add__grow">
          <label htmlFor={`${id}-description`}>Description (optional)</label>
          <input id={`${id}-description`} value={description} onChange={(e) => setDescription(e.target.value)} />
        </div>
        <button className="hh-button pp-align-end" type="submit" disabled={busy}>
          {busy ? 'Adding…' : 'Add'}
        </button>
      </div>
      <p className="hh-field__hint">
        Codes are what records store (for example lab_member or AF) and cannot be changed later. Use the same
        style as the other codes in this list.
      </p>
      {error && <Notice kind="error">{error}</Notice>}
    </form>
  );
}
