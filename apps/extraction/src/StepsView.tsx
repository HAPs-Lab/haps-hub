import { useState } from 'react';
import { shortDay, type BatchSample, type Step } from 'core/data';
import { Button } from 'core/ui';
import { Ban, BookOpen, Check, ChevronDown, ChevronRight, ChevronUp, Clock, CloudOff, Droplet, Flag, TriangleAlert, Undo2 } from 'core/ui/icons';
import { useLab } from './context';
import { differences, tileName, type Sheet, type StepSettings } from './logic';
import { MethodField, PartPill, StepIcon, VolumeField } from './parts';

interface Actions {
  mayEdit: boolean;
  settingsOf: (step: Step) => StepSettings;
  onStep: (step: Step) => void;
  /** Tick what is still empty. */
  onAll: (step: Step) => void;
  onTile: (step: Step, item: BatchSample) => void;
  onDetails: (step: Step, item: BatchSample) => void;
  onSettings: (step: Step, change: Partial<StepSettings>) => void;
  onVial: (step: Step) => void;
  /** Take the vial used last. */
  onLast: (step: Step) => void;
  onOff: (step: Step) => void;
  onUse: (step: Step) => void;
}

/** The batch on one page: a section per day that folds, a line per step. */
export function StepsView({
  sheet,
  openDays,
  openStep,
  onDay,
  ...actions
}: { sheet: Sheet; openDays: ReadonlySet<number>; openStep: string | null; onDay: (day: number) => void } & Actions) {
  return (
    <div className="ex-daylist">
      {sheet.days.map((day) => {
        const steps = sheet.batch.steps.filter((s) => s.day === day);
        const count = steps.filter((s) => s.confirm && !s.some);
        const ready = count.filter((s) => sheet.ready(s)).length;
        const when = [...new Set(steps.flatMap((s) => sheet.filled(s).flatMap((b) => b.values.done_on ?? [])))].sort();
        const open = openDays.has(day);
        const Fold = open ? ChevronDown : ChevronRight;
        return (
          <section key={day} className="ex-day">
            <h2>
              <button type="button" aria-expanded={open} onClick={() => onDay(day)}>
                <Fold aria-hidden="true" />
                <span>Day {day}</span>
                <small>{when.map(shortDay).join(', ')}</small>
                <span className="hh-grow" />
                <span className="ex-pips" aria-hidden="true">
                  {count.map((s) => (
                    <i key={s.id} data-kind={s.kind} data-s={sheet.off(s) ? 'off' : sheet.ready(s) ? 'full' : sheet.filled(s).length ? 'part' : undefined} />
                  ))}
                </span>
                <small>
                  {ready}/{count.length}
                </small>
              </button>
            </h2>
            {open && (
              <div className="ex-lines">
                {steps.map((s) => (
                  <Line key={s.id} sheet={sheet} step={s} open={openStep === s.id} {...actions} />
                ))}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}

function Line({ sheet, step, open, ...actions }: { sheet: Sheet; step: Step; open: boolean } & Actions) {
  const { vialName, roleName } = useLab();
  const { batch, items } = sheet;
  if (!step.confirm) {
    const Fold = open ? ChevronUp : ChevronDown;
    return (
      <div className="ex-line ex-line--read">
        <button type="button" className="ex-line__main" aria-expanded={open} onClick={() => actions.onStep(step)}>
          <BookOpen aria-hidden="true" />
          <span className="ex-line__text">{step.name}</span>
          <PartPill parts={batch.parts} part={step.part} />
          <Fold aria-hidden="true" />
        </button>
        {open && <p className="ex-how">{step.how || 'No instructions yet.'}</p>}
      </div>
    );
  }

  const boxes = sheet.filled(step);
  const off = !!sheet.off(step);
  const use = actions.settingsOf(step);
  const all = items.length;
  const state = off ? 'off' : boxes.length >= all ? 'full' : boxes.length ? 'part' : undefined;
  const special = boxes.filter((b) => b.values.result !== 'done' || b.values.comment || differences(step, b.values, use, vialName).length).length;
  const pending = boxes.some((b) => b.row?.needs_review);
  const standard = step.kind === 'standard';
  const vial = standard && !off && (vialName(use.standard_id, use.vial) || null);
  const about = off
    ? ['Not used in this batch']
    : [
        standard && use.volume_ul && `${use.volume_ul} µL`,
        standard && step.role !== 'surrogate' && roleName(step.role).toLowerCase(),
        step.some && 'only some samples',
        step.kind === 'ase' && use.method && `Method ${use.method}`,
        state === 'part' && `${boxes.length} of ${all}`,
      ].filter(Boolean);
  return (
    <div className="ex-line" data-kind={step.kind} data-tone={standard ? 'pink' : undefined} data-s={state} data-open={open || undefined}>
      <div className="ex-line__row">
        <button type="button" className="ex-line__main" aria-expanded={open} onClick={() => actions.onStep(step)}>
          <StepIcon step={step} />
          <span className="ex-line__text">
            <strong>{step.name}</strong>
            {(about.length > 0 || standard) && (
              <small>
                {standard && !off && (vial ? <b>{vial}</b> : <b className="ex-missing">vial?</b>)}
                {standard && !off && about.length > 0 && ' · '}
                {about.join(' · ')}
              </small>
            )}
          </span>
          {pending && (
            <span className="ex-note" title="A change waits for approval">
              <Clock aria-hidden="true" />
            </span>
          )}
          {special > 0 && (
            <span className="ex-note" title="Something noted">
              <Flag aria-hidden="true" />
              {special}
            </span>
          )}
          <PartPill parts={batch.parts} part={step.part} />
        </button>
        {!step.some && (
          <button
            type="button"
            className="ex-ok"
            style={{ '--p': `${(boxes.length / all) * 100}%` } as object}
            aria-label={state === 'full' ? `${step.name}: done` : off ? `${step.name}: not used` : `${step.name}: mark ${boxes.length ? `the other ${all - boxes.length}` : `all ${all}`} as done`}
            title={state === 'full' ? 'Done' : off ? 'Not used' : boxes.length ? `The other ${all - boxes.length}` : `All ${all}`}
            onClick={() => actions.onAll(step)}
          >
            <span>{off ? <Ban aria-hidden="true" /> : <Check aria-hidden="true" />}</span>
          </button>
        )}
      </div>
      {open && <Inside sheet={sheet} step={step} use={use} off={off} {...actions} />}
    </div>
  );
}

function Inside({ sheet, step, use, off, mayEdit, ...actions }: { sheet: Sheet; step: Step; use: StepSettings; off: boolean } & Actions) {
  const { vialName, lastVial } = useLab();
  // The next press on a sample opens its details instead of ticking it.
  const [special, setSpecial] = useState(false);
  const last = lastVial(step.name);
  if (off) {
    return (
      <div className="ex-inside">
        {mayEdit && (
          <div className="hh-row">
            <Button small icon={Undo2} onClick={() => actions.onUse(step)}>
              Use it after all
            </Button>
          </div>
        )}
      </div>
    );
  }
  return (
    <div className="ex-inside">
      {mayEdit && step.kind === 'standard' && (
        <div className="ex-with">
          {use.standard_id ? (
            <button type="button" className="hh-value" onClick={() => actions.onVial(step)}>
              <Droplet aria-hidden="true" />
              <strong>{vialName(use.standard_id, use.vial)}</strong>
            </button>
          ) : (
            <>
              {last && (
                <button type="button" className="hh-pick" onClick={() => actions.onLast(step)}>
                  <Droplet aria-hidden="true" />
                  <span className="hh-text">
                    Last: <strong>{vialName(last.standard_id, last.vial)}</strong>
                  </span>
                </button>
              )}
              <button type="button" className="hh-pick" onClick={() => actions.onVial(step)}>
                <span className="hh-text">{last ? 'Other' : 'Which vial?'}</span>
              </button>
            </>
          )}
          <VolumeField value={use.volume_ul} label={`Volume of ${step.name}`} onChange={(volume_ul) => actions.onSettings(step, { volume_ul })} />
        </div>
      )}
      {mayEdit && step.kind === 'ase' && (
        <div className="ex-with">
          <MethodField value={use.method} onChange={(method) => actions.onSettings(step, { method })} />
          {step.sequence && <small>Sequence {step.sequence}</small>}
        </div>
      )}
      <div className="ex-tiles" data-special={special || undefined}>
        {sheet.items.map((item) => {
          const shown = sheet.at(step, item);
          const [top, below] = tileName(item);
          const differs = shown ? differences(step, shown.values, use, vialName) : [];
          return (
            <button
              key={item.id}
              type="button"
              className="ex-tile"
              data-s={shown?.values.result ?? undefined}
              aria-pressed={!!shown}
              title={item.sample_code}
              onClick={() => {
                if (special) {
                  setSpecial(false);
                  actions.onDetails(step, item);
                } else actions.onTile(step, item);
              }}
            >
              <i>{item.position}</i>
              <strong>{top}</strong>
              <small data-differs={differs.length > 0 || undefined}>{differs[0] ?? below}</small>
              {(shown?.values.comment || shown?.row?.needs_review) && <u aria-label="Something noted" />}
              {shown?.waiting && <Unsent state={shown.waiting.state} />}
            </button>
          );
        })}
      </div>
      {step.how && <p className="ex-how">{step.how}</p>}
      {mayEdit && (
        <div className="hh-row ex-more">
          <button type="button" className="hh-pick" data-tone="amber" aria-pressed={special} onClick={() => setSpecial(!special)}>
            <Flag aria-hidden="true" />
            <span className="hh-text">{special ? 'Now press the sample' : 'Something else'}</span>
          </button>
          <span className="hh-grow" />
          {!sheet.filled(step).length && (
            <button type="button" className="hh-pick" onClick={() => actions.onOff(step)}>
              <Ban aria-hidden="true" />
              <span className="hh-text">Not used</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/** On a box that is not saved yet: only while there is trouble, not for the moment it takes. */
export function Unsent({ state }: { state: 'waiting' | 'clash' | 'refused' }) {
  const lab = useLab().state;
  const trouble = state !== 'waiting' || !lab.online || lab.signedOut || !!lab.error;
  if (!trouble) return null;
  return (
    <em title={state === 'waiting' ? 'Not sent yet' : 'Needs a look'}>
      {state === 'waiting' ? <CloudOff aria-label="Not sent yet" /> : <TriangleAlert aria-label="Needs a look" />}
    </em>
  );
}
