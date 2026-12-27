import { useState } from 'react';
import { friendlyError, type BatchSample } from 'core/data';
import { BackLink, Button, Notice, Skeleton, useConfirm, useToast } from 'core/ui';
import { Check, Plus, TestTubes, Trash2 } from 'core/ui/icons';
import { useLab, useSheet } from '../context';
import { changeSamples, type FreeSample } from '../data';
import { batchTitle, countText, plural, RULES, shortName, type Sheet } from '../logic';
import { goTo } from '../nav';
import { Chosen, SamplerPill } from '../parts';
import { SamplePicker } from '../SamplePicker';
import { useFreeSamples } from '../useFreeSamples';

/** Adding samples and lab blanks to a batch that has started, or taking some out. */
export function BatchSamplesPage({ id }: { id: string }) {
  const { state, mayEdit, mayReview } = useLab();
  const { sheet, missing } = useSheet(id);
  if (!sheet) return missing ? <Notice>This batch cannot be opened. <a href="#/">See the batches</a>.</Notice> : <Skeleton rows={4} label="Loading the batch…" />;
  if (!mayEdit || (sheet.batch.finished_on && !mayReview)) return <Notice>The samples of this batch are for editors. <a href={`#/batch/${id}`}>Back to the batch</a>.</Notice>;
  if (!state.online) return <Notice>Changing the samples of a batch needs a connection. <a href={`#/batch/${id}`}>Back to the batch</a>.</Notice>;
  return <Change sheet={sheet} />;
}

function Change({ sheet }: { sheet: Sheet }) {
  const { lab, network } = useLab();
  const toast = useToast();
  const [confirmDialog, confirm] = useConfirm();
  const { batch, items } = sheet;
  const { samples, error: loadError } = useFreeSamples(batch.project_id, batch.year, batch.sampler);
  const [add, setAdd] = useState<ReadonlyMap<string, FreeSample>>(new Map());
  const [out, setOut] = useState<ReadonlySet<string>>(new Set());
  const [blanks, setBlanks] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const what = network(batch.project_id);
  const stay = items.filter((i) => !out.has(i.id));
  const changed = add.size + out.size + blanks > 0;
  const filled = (i: BatchSample) => batch.steps.filter((s) => sheet.at(s, i)).length;

  function toggleOut(i: BatchSample) {
    const next = new Set(out);
    if (!next.delete(i.id)) next.add(i.id);
    setOut(next);
  }
  function toggleAdd(s: FreeSample) {
    const next = new Map(add);
    if (!next.delete(s.id)) next.set(s.id, s);
    setAdd(next);
  }

  async function save() {
    const lost = items.filter((i) => out.has(i.id) && filled(i));
    if (lost.length) {
      const ok = await confirm({
        title: `Take out ${lost.map(shortName).join(', ')}?`,
        text: `What is ticked for ${lost.length === 1 ? 'it' : 'them'} is lost, and ${lost.length === 1 ? 'it goes back to where it was' : 'they go back to where they were'} in the Sample Bank.`,
        action: 'Take out',
        icon: Trash2,
      });
      if (!ok) return;
    }
    setBusy(true);
    setError(null);
    try {
      await lab.send();
      await changeSamples(batch.id, { add: [...add.keys()], blanks, remove: [...out] });
      await lab.refresh();
      toast({ text: 'Samples of the batch changed' });
      goTo(`/batch/${batch.id}`);
    } catch (e) {
      setError(friendlyError(e, RULES));
      setBusy(false);
    }
  }

  return (
    <div className="hh-stack">
      <div className="hh-title ex-title">
        <BackLink href={`#/batch/${batch.id}`} label="Back to the batch" />
        <div className="hh-grow">
          <h1>
            {batchTitle(batch, what)} <SamplerPill sampler={batch.sampler} />
          </h1>
          <small className="hh-meta">Samples of the batch</small>
        </div>
      </div>
      <section className="ex-box">
        <h2>
          <TestTubes aria-hidden="true" />
          In this batch
          <span className="ex-count">{stay.length + add.size + blanks}</span>
          <Button small kind="soft" icon={Plus} onClick={() => setBlanks(blanks + 1)}>
            Lab blank
          </Button>
        </h2>
        <small>{countText([...stay, ...add.values()], blanks)}. New ones get the next numbers.</small>
        <div className="ex-chosenlist">
          {items.map((i) =>
            out.has(i.id) ? (
              <button key={i.id} type="button" className="ex-chosen" data-out title="Keep it" onClick={() => toggleOut(i)}>
                <span className="ex-count">{i.position}</span>
                <s>{shortName(i)}</s>
              </button>
            ) : (
              <Chosen key={i.id} tone={i.kind === 'lab_blank' ? 'violet' : undefined} onRemove={() => toggleOut(i)}>
                <span className="ex-count">{i.position}</span>
                {shortName(i)}
              </Chosen>
            ),
          )}
          {[...add.values()].map((s) => (
            <Chosen key={s.id} tone="green" onRemove={() => toggleAdd(s)}>
              {shortName({ ...s, extraction_date: null })}
            </Chosen>
          ))}
          {Array.from({ length: blanks }, (_, i) => (
            <Chosen key={i} tone="violet" onRemove={() => setBlanks(blanks - 1)}>
              New lab blank
            </Chosen>
          ))}
        </div>
      </section>
      <SamplePicker samples={samples} error={loadError} chosen={new Set(add.keys())} onToggle={toggleAdd} what={`${what} ${batch.sampler} ${batch.year}`} />
      <div className="ex-bottom">
        {error && <Notice kind="error">{error}</Notice>}
        <div className="ex-go">
          <span className="hh-grow">
            <strong>{changed ? [add.size + blanks > 0 && `${plural(add.size + blanks, 'sample')} more`, out.size > 0 && `${out.size} taken out`].filter(Boolean).join(', ') : 'Nothing changed yet'}</strong>
          </span>
          <Button kind="primary" icon={Check} disabled={!changed || busy || !stay.length} onClick={() => void save()}>
            Save
          </Button>
        </div>
      </div>
      {confirmDialog}
    </div>
  );
}
