import { useCallback, useMemo, useState, type FormEvent } from 'react';
import type { VocabEntry } from 'core/data';
import { Button, Chip, Dialog, Disclosure, HistoryPanel, Notice, Skeleton, Switch } from 'core/ui';
import { EyeOff, History, ListPlus, Pencil, Plus } from 'core/ui/icons';
import { createVocab, fetchProjects, fetchVocab, updateVocab } from '../data';
import { useLoad } from '../hooks';
import { peopleError } from '../logic';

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
  const [editing, setEditing] = useState<VocabEntry | null>(null);
  const [adding, setAdding] = useState<Group | null>(null);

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

  function done() {
    setEditing(null);
    setAdding(null);
    reload();
  }

  return (
    <div className="hh-stack">
      <div className="hh-title">
        <h1>Lists</h1>
      </div>
      {error && <Notice kind="error">{error}</Notice>}
      {!data && !error && <Skeleton />}
      <div className="pp-lists">
        {groups.map((g) => (
          <section key={g.key} className="hh-card hh-stack">
            <div className="hh-row">
              <h2>{listTitle(g.list)}</h2>
              {g.projectCode && <Chip tone="green">{g.projectCode}</Chip>}
            </div>
            <div className="hh-row">
              {g.entries.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  className={`hh-pick${v.active ? '' : ' pp-retired'}`}
                  title={v.active ? 'Edit' : 'Retired. Edit'}
                  onClick={() => setEditing(v)}
                >
                  {!v.active && <EyeOff aria-hidden="true" />}
                  <span className="hh-text">{v.label}</span>
                  {!v.active && <span className="hh-visually-hidden"> (retired)</span>}
                </button>
              ))}
              <Button kind="soft" icon={Plus} onClick={() => setAdding(g)}>
                Add
              </Button>
            </div>
          </section>
        ))}
      </div>
      <Dialog open={!!editing} onClose={() => setEditing(null)} title={editing?.label ?? ''} icon={Pencil}>
        {editing && <EditEntry key={editing.id} entry={editing} onSaved={done} />}
      </Dialog>
      <Dialog
        open={!!adding}
        onClose={() => setAdding(null)}
        title={adding ? `Add to ${listTitle(adding.list)}` : ''}
        icon={ListPlus}
      >
        {adding && <AddEntry key={adding.key} group={adding} onSaved={done} />}
      </Dialog>
    </div>
  );
}

function EditEntry({ entry, onSaved }: { entry: VocabEntry; onSaved: () => void }) {
  const [label, setLabel] = useState(entry.label);
  const [description, setDescription] = useState(entry.description ?? '');
  const [order, setOrder] = useState(String(entry.sort_order));
  const [active, setActive] = useState(entry.active);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!label.trim()) return setError('Enter a name.');
    setBusy(true);
    setError(null);
    try {
      await updateVocab(entry, {
        label: label.trim(),
        description: description.trim() || null,
        sort_order: Number.parseInt(order, 10) || 0,
        active,
      });
      onSaved();
    } catch (err) {
      setError(peopleError(err));
      setBusy(false);
    }
  }

  return (
    <>
      <form className="hh-stack" onSubmit={onSubmit}>
        <div className="hh-field">
          <label htmlFor="ve-label">Name</label>
          <input id="ve-label" value={label} onChange={(e) => setLabel(e.target.value)} />
        </div>
        <div className="hh-field">
          <label htmlFor="ve-description">Description</label>
          <input id="ve-description" value={description} onChange={(e) => setDescription(e.target.value)} />
        </div>
        <div className="pp-pair">
          <div className="hh-field">
            <label htmlFor="ve-order">Position</label>
            <input id="ve-order" type="number" step={10} value={order} onChange={(e) => setOrder(e.target.value)} />
          </div>
          <div className="hh-field">
            <span className="hh-label">Code</span>
            <span className="hh-mono pp-code">{entry.code}</span>
          </div>
        </div>
        <Switch
          label="Can be picked"
          hint="Off: records that use it keep it, but nobody can choose it again."
          checked={active}
          onChange={setActive}
        />
        {error && <Notice kind="error">{error}</Notice>}
        <div className="hh-row hh-row--end">
          <Button kind="primary" type="submit" disabled={busy}>
            {busy ? 'Saving…' : 'Save'}
          </Button>
        </div>
      </form>
      <Disclosure title="History" icon={History} tone="stone">
        <HistoryPanel app="people" table="vocab" recordId={entry.id} onRestored={onSaved} />
      </Disclosure>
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

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!code.trim() || !label.trim()) return setError('Enter both a name and a code.');
    if (group.entries.some((v) => v.code === code.trim())) {
      return setError(`The code ${code.trim()} is already in this list.`);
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
      onSaved();
    } catch (err) {
      setError(peopleError(err));
      setBusy(false);
    }
  }

  const example = group.entries[0]?.code;
  return (
    <form className="hh-stack" onSubmit={onSubmit}>
      <div className="hh-field">
        <label htmlFor="va-label">Name</label>
        <input id="va-label" value={label} onChange={(e) => setLabel(e.target.value)} />
      </div>
      <div className="hh-field">
        <label htmlFor="va-code">Code</label>
        <input
          id="va-code"
          className="hh-mono"
          aria-describedby="va-code-hint"
          value={code}
          onChange={(e) => setCode(e.target.value)}
        />
        <span id="va-code-hint" className="hh-field__hint">
          Stored in records and cannot change later.{example && ` Same style as ${example}.`}
        </span>
      </div>
      <div className="hh-field">
        <label htmlFor="va-description">Description (optional)</label>
        <input id="va-description" value={description} onChange={(e) => setDescription(e.target.value)} />
      </div>
      {error && <Notice kind="error">{error}</Notice>}
      <div className="hh-row hh-row--end">
        <Button kind="primary" icon={Plus} type="submit" disabled={busy}>
          {busy ? 'Adding…' : 'Add'}
        </Button>
      </div>
    </form>
  );
}
