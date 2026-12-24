import { useState } from 'react';
import { useAuth } from 'core/auth';
import { canEdit, type Chemical } from 'core/data';
import { BackLink, Button, Chip, Dialog, Disclosure, HistoryPanel, IconBadge, IconButton, Notice, PendingBar, Skeleton, useConfirm } from 'core/ui';
import { Atom, ChevronRight, History, Pencil, Trash2 } from 'core/ui/icons';
import { deleteChemical } from '../data';
import { roleTone, useRegister } from '../hooks';
import { byNewest, isAllEmpty, standardError } from '../logic';
import { goTo } from '../nav';
import { Amount, Vial } from '../parts';
import { ChemicalForm } from './ChemicalForm';

/** One chemical: what it is, and which standards have it at what concentration. */
export function ChemicalPage({ id }: { id: string }) {
  const { access } = useAuth();
  const { data, error, reload } = useRegister();
  const [editing, setEditing] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [confirmDialog, confirm] = useConfirm();

  if (error && !data) return <Notice kind="error">{error}</Notice>;
  if (!data) return <Skeleton rows={3} />;
  const c = data.chemicals.find((x) => x.id === id);
  if (!c) {
    return (
      <Notice kind="error">
        This chemical was not found. <a href="#/chemicals">See all chemicals</a>.
      </Notice>
    );
  }
  const inside = data.standards.filter((s) => data.contents.get(s.id)?.chemicals.has(c.id)).sort(byNewest);
  const facts = [c.cas && `CAS ${c.cas}`, c.molecular_weight_g_mol && `${c.molecular_weight_g_mol} g/mol`, c.synonyms].filter(Boolean);

  async function onDelete(chemical: Chemical) {
    const ok = await confirm({ title: `Delete ${chemical.name}?`, text: 'Only for chemicals added by mistake.', action: 'Delete', icon: Trash2 });
    if (!ok) return;
    try {
      await deleteChemical(chemical.id);
      goTo('#/chemicals');
    } catch (e) {
      setActionError(standardError(e));
    }
  }

  return (
    <div className="hh-stack">
      <div className="hh-title">
        <BackLink href="#/chemicals" label="All chemicals" />
        <h1>{c.name}</h1>
        <div className="hh-row">
          {access?.is_admin && <IconButton icon={Trash2} label="Delete" tone="red" onClick={() => void onDelete(c)} />}
          {canEdit(access, 'standards') && (
            <Button kind="primary" icon={Pencil} onClick={() => setEditing(true)}>
              Edit
            </Button>
          )}
        </div>
      </div>
      {c.needs_review && (
        <PendingBar
          key={c.updated_at}
          app="standards"
          table="chemicals"
          recordId={c.id}
          name={c.name}
          onDone={(removed) => (removed ? goTo('#/chemicals') : reload())}
        />
      )}
      {actionError && <Notice kind="error">{actionError}</Notice>}

      <section className="hh-card sd-summary">
        <IconBadge icon={Atom} look="soft" />
        <div className="sd-summary__text">
          <p className="sd-about">
            {c.compound_class && <Chip tone="pink">{c.compound_class}</Chip>}
            {facts.map((f) => (
              <span key={f}>{f}</span>
            ))}
            {!c.compound_class && !facts.length && <span className="hh-muted">No CAS number yet</span>}
          </p>
          {c.notes && <p className="hh-small">{c.notes}</p>}
        </div>
      </section>

      <section className="hh-card">
        <div className="sd-cardhead">
          <h2>Standards with it</h2>
          {inside.length > 0 && <Chip>{inside.length}</Chip>}
        </div>
        {inside.length === 0 && <p className="hh-muted">None yet.</p>}
        <ul className="hh-plain sd-with">
          {inside.map((s) => (
            <li key={s.id}>
              <a href={`#/standard/${s.id}`}>
                <Vial small tone={roleTone(s.standard_role)} empty={isAllEmpty(s)} />
                <strong>{s.code}</strong>
                <span className="hh-meta">{s.name}</span>
                <Amount value={data.contents.get(s.id)!.chemicals.get(c.id)!} unit="pg/µL" digits={5} />
                <ChevronRight className="hh-item__go" aria-hidden="true" />
              </a>
            </li>
          ))}
        </ul>
      </section>

      <Disclosure title="History" icon={History} tone="stone">
        <HistoryPanel key={c.updated_at} app="standards" table="chemicals" recordId={c.id} onRestored={reload} />
      </Disclosure>
      <Dialog open={editing} onClose={() => setEditing(false)} title={c.name} icon={Atom}>
        <ChemicalForm
          chemical={c}
          chemicals={data.chemicals}
          onSaved={() => {
            setEditing(false);
            reload();
          }}
        />
      </Dialog>
      {confirmDialog}
    </div>
  );
}
