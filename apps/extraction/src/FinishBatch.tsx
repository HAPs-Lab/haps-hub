import { useState } from 'react';
import { friendlyError, today } from 'core/data';
import { Button, Dialog, Notice, useToast } from 'core/ui';
import { FlagTriangleRight, TriangleAlert } from 'core/ui/icons';
import { useLab } from './context';
import { updateBatch } from './data';
import { plural, RULES, shortName, type Sheet } from './logic';
import { DayPick } from './parts';

export function FinishBatch({ sheet, open, onClose, onDone }: { sheet: Sheet; open: boolean; onClose: () => void; onDone: () => void }) {
  return (
    <Dialog open={open} onClose={onClose} title="Finish batch" icon={FlagTriangleRight}>
      <Form sheet={sheet} onClose={onClose} onDone={onDone} />
    </Dialog>
  );
}

function Form({ sheet, onClose, onDone }: { sheet: Sheet; onClose: () => void; onDone: () => void }) {
  const { lab, state } = useLab();
  const toast = useToast();
  const { batch, items } = sheet;
  const [day, setDay] = useState(today);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const open = sheet.toConfirm.filter((s) => !sheet.ready(s)).map((step) => ({ step, left: items.filter((i) => !sheet.at(step, i)) }));
  const started = open.filter((o) => o.left.length < items.length);
  const untouched = open.filter((o) => o.left.length === items.length);
  const code = `${batch.batch_code.replace(/_[B-Z]$/, '')}-${day.replaceAll('-', '')}${batch.letter ? `_${batch.letter}` : ''}`;

  async function finish() {
    setBusy(true);
    setError(null);
    try {
      // What was ticked last goes first, so that it does not count as a late change.
      await lab.send();
      if ([...lab.get().queue.values()].some((w) => w.box.batch_id === batch.id)) {
        throw new Error('Some entries of this batch are not sent yet. Press the cloud at the top to see them.');
      }
      const saved = await updateBatch(batch, { finished_on: day });
      await lab.watch(batch.id);
      await lab.refresh();
      onClose();
      onDone();
      toast({
        text: `Finished: ${saved.batch_code}`,
        undo: () => void updateBatch(saved, { finished_on: null }).then(lab.refresh, (e: unknown) => toast({ kind: 'error', text: friendlyError(e, RULES) })),
      });
    } catch (e) {
      setError(friendlyError(e, RULES));
      setBusy(false);
    }
  }

  return (
    <>
      {open.length > 0 && (
        <div className="ex-clash" data-tone="amber">
          <strong>
            <TriangleAlert aria-hidden="true" />
            Not confirmed yet
          </strong>
          {started.map(({ step, left }) => (
            <p key={step.id}>
              <strong>{step.name}</strong>: {left.map(shortName).join(', ')}
            </p>
          ))}
          {untouched.length > 0 && <p>{untouched.length > 3 ? `${plural(untouched.length, 'step')} not started` : `${untouched.map((o) => o.step.name).join(', ')}: no sample`}</p>}
        </div>
      )}
      <div className="hh-field">
        <span className="hh-label">Last day</span>
        <DayPick label="Last day" day={day} near="before" onChange={setDay} />
      </div>
      <p className="ex-code">{code}</p>
      {error && <Notice kind="error">{error}</Notice>}
      <div className="hh-row hh-row--end">
        <Button data-autofocus onClick={onClose}>
          Not yet
        </Button>
        <Button kind="primary" icon={FlagTriangleRight} disabled={busy || !state.online} onClick={() => void finish()}>
          {open.length ? 'Finish, leave them empty' : 'Finish'}
        </Button>
      </div>
    </>
  );
}
