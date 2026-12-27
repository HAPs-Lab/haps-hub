import { useState } from 'react';
import { today, type BatchSample, type EntryResult, type EntryValues, type Step } from 'core/data';
import { Button, DateField, Disclosure, HistoryPanel, IconButton, Notice, OpenIn, PendingBar, Pick, SidePanel, When, type Tone } from 'core/ui';
import { Ban, Check, Droplet, History, TriangleAlert, Undo2, X, type LucideIcon } from 'core/ui/icons';
import { useLab } from './context';
import { shortName, type Sheet, type StepSettings } from './logic';
import { MethodField, VolumeField } from './parts';
import { EMPTY } from './queue';
import { VialPicker } from './VialPicker';

const RESULTS: { value: EntryResult; label: string; icon: LucideIcon; tone: Tone }[] = [
  { value: 'done', label: 'Done', icon: Check, tone: 'green' },
  { value: 'not_done', label: 'Not done', icon: Ban, tone: 'stone' },
  { value: 'problem', label: 'Problem', icon: TriangleAlert, tone: 'coral' },
];

/** Everything about one box: for what is not simply done, and to see who did it. */
export function BoxPanel({
  sheet,
  step,
  item,
  usual,
  mayEdit,
  onClose,
  onSave,
}: {
  sheet: Sheet;
  step: Step;
  item: BatchSample;
  usual: StepSettings;
  mayEdit: boolean;
  onClose: () => void;
  onSave: (values: EntryValues) => void;
}) {
  const { lab, state, who, staff, person, vialName, standard } = useLab();
  const shown = sheet.at(step, item);
  const [draft, setDraft] = useState<EntryValues>(
    () => shown?.values ?? { ...EMPTY, ...who, result: 'done', volume_ul: usual.volume_ul, standard_id: usual.standard_id, vial: usual.vial, method: usual.method },
  );
  const [choosing, setChoosing] = useState(false);
  const change = (c: Partial<EntryValues>) => setDraft((d) => ({ ...d, ...c }));
  const isStandard = step.kind === 'standard';
  const needsVial = isStandard && draft.result === 'done' && !draft.standard_id;
  const row = shown?.row;
  const vial = standard(draft.standard_id);
  // Someone who is no longer in the lab stays on what they did.
  const people = staff.some((p) => p.id === draft.person_id) ? staff : [...staff, ...(person(draft.person_id) ? [person(draft.person_id)!] : [])];

  function save() {
    onSave({
      ...draft,
      comment: draft.comment?.trim() || null,
      ...(isStandard ? {} : { volume_ul: null, standard_id: null, vial: null }),
      ...(step.kind === 'ase' ? {} : { method: null }),
    });
  }

  return (
    <SidePanel label={`${shortName(item)}, ${step.name}`} onClose={onClose}>
      <header className="ex-panelhead">
        <span className="ex-count">{item.position}</span>
        <div className="hh-grow">
          <h2>{shortName(item)}</h2>
          <small>{step.name}</small>
        </div>
        <IconButton icon={X} label="Close" className="hh-button--bare" onClick={onClose} />
      </header>
      {row?.needs_review && state.online && (
        <PendingBar key={row.updated_at} app="extraction" table="batch_entries" recordId={row.id} name={shortName(item)} onDone={() => void lab.refresh().then(onClose)} />
      )}
      {shown?.waiting?.state === 'refused' && (
        <Notice kind="error">
          Not saved: {shown.waiting.error}{' '}
          <button type="button" className="ex-link" onClick={() => (lab.discard(shown.waiting!.key), onClose())}>
            Discard it
          </button>
        </Notice>
      )}

      {mayEdit ? (
        <>
          <div className="ex-three" role="group" aria-label="Result">
            {RESULTS.map((r) => (
              <Pick key={r.value} icon={r.icon} tone={r.tone} on={draft.result === r.value} onClick={() => change({ result: r.value })}>
                {r.label}
              </Pick>
            ))}
          </div>
          {isStandard && (
            <div className="ex-with">
              <button type="button" className="hh-value hh-grow" data-missing={needsVial || undefined} onClick={() => setChoosing(true)}>
                <Droplet aria-hidden="true" />
                {draft.standard_id ? <strong>{vialName(draft.standard_id, draft.vial)}</strong> : 'Which vial?'}
              </button>
              <VolumeField value={draft.volume_ul} onChange={(volume_ul) => change({ volume_ul })} />
            </div>
          )}
          {step.kind === 'ase' && (
            <div className="ex-with">
              <MethodField value={draft.method} onChange={(method) => change({ method })} />
            </div>
          )}
          <div className="hh-field">
            <label htmlFor="ex-comment">Comment</label>
            <textarea id="ex-comment" rows={2} placeholder="What happened" value={draft.comment ?? ''} onChange={(e) => change({ comment: e.target.value })} />
          </div>
          <div className="ex-whowhen">
            <select className="hh-control" aria-label="Who did it" value={draft.person_id ?? ''} onChange={(e) => change({ person_id: e.target.value })}>
              {people.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.full_name}
                </option>
              ))}
            </select>
            <DateField label="Day" day={draft.done_on} start={today()} onChange={(v) => change({ done_on: v.day })} />
          </div>
          <div className="hh-row">
            {shown && (
              <Button icon={Undo2} onClick={() => onSave(EMPTY)}>
                Take back
              </Button>
            )}
            <span className="hh-grow" />
            <Button kind="primary" icon={Check} disabled={needsVial} onClick={save}>
              Save
            </Button>
          </div>
        </>
      ) : (
        <p>
          {shown ? [RESULTS.find((r) => r.value === draft.result)?.label, isStandard && draft.volume_ul && `${draft.volume_ul} µL`, vialName(draft.standard_id, draft.vial), draft.method && `method ${draft.method}`].filter(Boolean).join(', ') : 'Empty'}
          {draft.comment && shown && <span className="ex-quote">{draft.comment}</span>}
        </p>
      )}

      {row && (
        <p className="hh-meta">
          {shown?.waiting ? 'Your change is not sent yet. Before it: ' : ''}
          {person(row.updated_by)?.full_name ?? 'Someone'}, <When date={row.updated_at} />
        </p>
      )}
      <div className="hh-row">
        {vial && <OpenIn app="standards" page="standards" id={vial.id} label={vial.code} />}
        <OpenIn app="sample-bank" page="samples" id={item.sample_id} label={shortName(item)} />
      </div>
      {row && state.online && (
        <Disclosure title="History" icon={History} tone="stone">
          <HistoryPanel key={row.updated_at} app="extraction" table="batch_entries" recordId={row.id} onRestored={() => void lab.refresh()} />
        </Disclosure>
      )}
      <VialPicker
        step={choosing ? step : null}
        onClose={() => setChoosing(false)}
        onPicked={(standard_id, v) => {
          change({ standard_id, vial: v });
          setChoosing(false);
        }}
      />
    </SidePanel>
  );
}
