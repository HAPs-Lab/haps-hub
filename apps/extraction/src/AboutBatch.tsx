import { useState } from 'react';
import { dayText, friendlyError, type ExtractionBatch } from 'core/data';
import { Button, ButtonLink, DateField, Dialog, Disclosure, HistoryPanel, Notice, recordUrl, useConfirm, useToast } from 'core/ui';
import { History, Info, Pencil, RotateCcw, Trash2 } from 'core/ui/icons';
import { useLab } from './context';
import { deleteBatch, updateBatch, type BatchChange } from './data';
import { RULES, shortName, type Sheet } from './logic';

export function AboutBatch({ sheet, open, mayDelete, onClose, onGone }: { sheet: Sheet; open: boolean; mayDelete: boolean; onClose: () => void; onGone: () => void }) {
  return (
    <Dialog open={open} onClose={onClose} title="About this batch" icon={Info}>
      <Contents sheet={sheet} mayDelete={mayDelete} onClose={onClose} onGone={onGone} />
    </Dialog>
  );
}

function Contents({ sheet, mayDelete, onClose, onGone }: { sheet: Sheet; mayDelete: boolean; onClose: () => void; onGone: () => void }) {
  const { lab, state, mayEdit, mayReview, procedure, person } = useLab();
  const toast = useToast();
  const [confirmDialog, confirm] = useConfirm();
  const { batch, items } = sheet;
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [notes, setNotes] = useState<string | null>(null);
  const p = procedure(batch.procedure_id);
  const boxes = batch.steps.flatMap((s) => sheet.filled(s).map((b) => b.values));
  const people = [...new Set(boxes.map((v) => v.person_id))].flatMap((id) => person(id)?.full_name ?? []);
  const may = mayEdit && state.online && !busy;

  async function run(work: () => Promise<unknown>, done?: string) {
    setBusy(true);
    setError(null);
    try {
      await work();
      await lab.refresh();
      if (done) toast({ text: done });
      return true;
    } catch (e) {
      setError(friendlyError(e, RULES));
      return false;
    } finally {
      setBusy(false);
    }
  }
  const change = (c: BatchChange, done: string) => run(() => updateBatch(batch, c), done);

  async function remove() {
    const ok = await confirm({
      title: 'Delete this batch?',
      text: `Its ${items.length} samples go back to where they were in the Sample Bank, its lab blanks disappear, and everything ticked is lost.`,
      action: 'Delete',
      icon: Trash2,
    });
    if (ok && (await run(() => deleteBatch(batch.id), 'Batch deleted'))) onGone();
  }

  return (
    <>
      <p className="ex-code">
        {batch.batch_code}
        {batch.finished_on ? '' : '…'}
      </p>
      <dl className="ex-facts">
        <dt>Procedure</dt>
        <dd>
          <a href={`#/procedure/${batch.procedure_id}`}>{p?.title ?? 'Procedure'}</a> <small>{p?.code}</small>
        </dd>
        <dt>First day</dt>
        <dd>
          {may ? (
            <DateField label="First day" day={batch.started_on} onChange={(v) => v.day && void change({ started_on: v.day }, 'First day changed, also for the lab blanks')} />
          ) : (
            dayText(batch.started_on)
          )}
        </dd>
        <dt>Last day</dt>
        <dd>
          {batch.finished_on ? (
            may ? (
              <DateField label="Last day" day={batch.finished_on} onChange={(v) => v.day && void change({ finished_on: v.day }, 'Last day changed')} />
            ) : (
              dayText(batch.finished_on)
            )
          ) : (
            'not finished'
          )}
        </dd>
        <dt>Done by</dt>
        <dd>{people.join(', ') || 'nobody yet'}</dd>
      </dl>
      <ul className="hh-plain ex-chosenlist">
        {items.map((i) => (
          <li key={i.id}>
            <a className="ex-chosen" href={recordUrl('samples', i.sample_id)} title={`${i.sample_code}, in the Sample Bank`}>
              <span className="ex-count">{i.position}</span>
              {shortName(i)}
            </a>
          </li>
        ))}
      </ul>
      <div className="hh-field">
        <label htmlFor="ex-notes">Comment about the batch</label>
        <textarea id="ex-notes" rows={2} disabled={!may} value={notes ?? batch.notes ?? ''} onChange={(e) => setNotes(e.target.value)} />
      </div>
      {error && <Notice kind="error">{error}</Notice>}
      {mayEdit && !state.online && <p className="hh-muted">Changing the batch needs a connection.</p>}
      <div className="hh-row">
        {may && (!batch.finished_on || mayReview) && (
          <ButtonLink icon={Pencil} href={`#/batch/${batch.id}/samples`}>
            Samples
          </ButtonLink>
        )}
        {may && batch.finished_on && (
          <Button icon={RotateCcw} onClick={() => void change({ finished_on: null }, 'The batch is open again')}>
            Open again
          </Button>
        )}
        {may && mayDelete && (
          <Button icon={Trash2} tone="red" onClick={() => void remove()}>
            Delete
          </Button>
        )}
        <span className="hh-grow" />
        <SaveOrClose batch={batch} notes={notes} busy={busy} onClose={onClose} onSave={() => void change({ notes: notes!.trim() || null }, 'Comment saved').then((ok) => ok && setNotes(null))} />
      </div>
      {state.online && (
        <Disclosure title="History" icon={History} tone="stone">
          <HistoryPanel key={batch.updated_at} app="extraction" table="extraction_batches" recordId={batch.id} onRestored={() => void lab.refresh()} />
        </Disclosure>
      )}
      {confirmDialog}
    </>
  );
}

function SaveOrClose({ batch, notes, busy, onSave, onClose }: { batch: ExtractionBatch; notes: string | null; busy: boolean; onSave: () => void; onClose: () => void }) {
  if (notes !== null && notes.trim() !== (batch.notes ?? '')) {
    return (
      <Button kind="primary" disabled={busy} onClick={onSave}>
        Save comment
      </Button>
    );
  }
  return <Button onClick={onClose}>Close</Button>;
}
