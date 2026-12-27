import { useState } from 'react';
import { friendlyError, type Procedure, type Step } from 'core/data';
import { BackLink, Button, Disclosure, HistoryPanel, IconButton, Notice, PendingBar, Pick, useConfirm, useToast } from 'core/ui';
import { Archive, ArrowUpDown, ChevronDown, ChevronUp, CircleCheckBig, Copy, History, Pencil, Plus, RotateCcw, Trash2 } from 'core/ui/icons';
import { useLab } from '../context';
import { addProcedures, deleteProcedure, updateProcedure, type ProcedureFields } from '../data';
import { byDay, moveStep, placeStep, RULES, tidyStep } from '../logic';
import { goTo } from '../nav';
import { PartPill, SamplerPill, StepIcon } from '../parts';
import { ProcedureForm } from '../ProcedureForm';
import { StepForm } from '../StepForm';

export function ProcedurePage({ id }: { id: string }) {
  const { procedure } = useLab();
  const p = procedure(id);
  if (!p) {
    return (
      <Notice>
        This procedure does not exist. <a href="#/procedures">See the procedures</a>.
      </Notice>
    );
  }
  return <Edit procedure={p} />;
}

function Edit({ procedure: p }: { procedure: Procedure }) {
  const { lab, state, mayEdit, mayReview, me, roleName } = useLab();
  const toast = useToast();
  const [confirmDialog, confirm] = useConfirm();
  const [order, setOrder] = useState(false);
  const [extraDay, setExtraDay] = useState(p.steps.length ? 0 : 1);
  const [form, setForm] = useState<{ step?: Step; day: number } | null>(null);
  const [dialog, setDialog] = useState<'edit' | 'copy' | null>(null);
  const may = mayEdit && state.online;
  const days = [...new Set([...p.steps.map((s) => s.day), ...(extraDay ? [extraDay] : [])])].sort((a, b) => a - b);
  const last = days.at(-1) ?? 0;
  const inBatches = [...state.batches.values()].some((b) => b.procedure_id === p.id && !b.finished_on);

  /** Saves right away, and says how to undo it. Gives back what went wrong. */
  async function save(change: Partial<ProcedureFields>, text?: string): Promise<string | null> {
    try {
      const saved = await updateProcedure(p, change);
      await lab.refresh();
      const before = Object.fromEntries(Object.keys(change).map((k) => [k, p[k as keyof ProcedureFields]]));
      if (text) toast({ text, undo: () => void updateProcedure(saved, before).then(lab.refresh, fail) });
      return null;
    } catch (e) {
      return friendlyError(e, RULES);
    }
  }
  const fail = (e: unknown) => toast({ kind: 'error', text: typeof e === 'string' ? e : friendlyError(e, RULES) });
  const saveSteps = async (steps: Step[], text?: string) => {
    const why = await save({ steps }, text);
    if (why) fail(why);
    return !why;
  };

  async function remove() {
    const ok = await confirm({ title: `Delete ${p.code}?`, text: 'Only possible as long as no batch was made with it.', action: 'Delete', icon: Trash2 });
    if (!ok) return;
    try {
      await deleteProcedure(p.id);
      await lab.refresh();
      goTo('/procedures');
      toast({ text: `${p.code} deleted` });
    } catch (e) {
      fail(e);
    }
  }

  return (
    <div className="hh-stack ex-procedure">
      <div className="hh-title ex-title">
        <BackLink href="#/procedures" label="All procedures" />
        <div className="hh-grow">
          <h1>
            {p.title} <SamplerPill sampler={p.sampler} />
          </h1>
          <small>{[p.code, !p.active && 'no longer used', p.parts.length > 0 && p.parts.join(', ')].filter(Boolean).join(' · ')}</small>
        </div>
        {may && <IconButton icon={Pencil} label="Name, code and parts" onClick={() => setDialog('edit')} />}
        {may && <IconButton icon={Copy} label="Make a copy" onClick={() => setDialog('copy')} />}
      </div>
      {p.needs_review && state.online && (
        <PendingBar
          key={p.updated_at}
          app="extraction"
          table="procedures"
          recordId={p.id}
          name={p.code}
          onDone={(removed) => void lab.refresh().then(() => removed && goTo('/procedures'))}
        />
      )}
      {mayEdit && !state.online && <Notice>Changing a procedure needs a connection.</Notice>}
      {may && (
        <div className="hh-row ex-hintrow">
          <small className="hh-grow">
            Press a step to change it. <CircleCheckBig aria-label="The tick" /> on: the operator confirms it.{inBatches && ' Open batches keep the steps they started with.'}
          </small>
          {p.steps.length > 1 && (
            <Pick icon={ArrowUpDown} on={order} onClick={() => setOrder(!order)}>
              Order
            </Pick>
          )}
        </div>
      )}
      {days.map((day) => (
        <section key={day} className="ex-day">
          <h2 className="ex-day__plain">
            Day {day}
            <span className="hh-grow" />
            {may && (
              <Button small icon={Plus} onClick={() => setForm({ day })}>
                Step
              </Button>
            )}
          </h2>
          <div className="ex-lines">
            {byDay(p.steps)
              .filter((s) => s.day === day)
              .map((s) => (
                <StepLine
                  key={s.id}
                  step={s}
                  parts={p.parts}
                  role={roleName(s.role)}
                  may={may}
                  order={order}
                  onOpen={() => setForm({ step: s, day })}
                  onMove={(by) => void saveSteps(moveStep(p.steps, s.id, by))}
                  onConfirm={() => void saveSteps(p.steps.map((x) => (x.id === s.id ? { ...x, confirm: !x.confirm } : x)))}
                />
              ))}
            {!p.steps.some((s) => s.day === day) && <p className="hh-muted ex-none">No steps yet.</p>}
          </div>
        </section>
      ))}
      {may && (
        <div className="hh-row">
          {p.steps.some((s) => s.day === last) && (
            <Button icon={Plus} onClick={() => setExtraDay(last + 1)}>
              Day {last + 1}
            </Button>
          )}
          <span className="hh-grow" />
          {p.steps.length > 0 && (
            <Button icon={p.active ? Archive : RotateCcw} onClick={() => void save({ active: !p.active }, p.active ? 'No longer offered for new batches' : 'In use again').then((why) => why && fail(why))}>
              {p.active ? 'No longer used' : 'Use again'}
            </Button>
          )}
          {(mayReview || p.created_by === me) && <IconButton icon={Trash2} label="Delete" tone="red" onClick={() => void remove()} />}
        </div>
      )}
      {state.online && (
        <Disclosure title="History" icon={History} tone="stone">
          <HistoryPanel key={p.updated_at} app="extraction" table="procedures" recordId={p.id} onRestored={() => void lab.refresh()} />
        </Disclosure>
      )}

      <StepForm
        open={!!form}
        title={form?.step ? 'Change step' : 'New step'}
        step={form?.step}
        parts={p.parts}
        days={Math.max(last, 1)}
        day={form?.day ?? 1}
        onClose={() => setForm(null)}
        onSave={async (step) => {
          if (await saveSteps(placeStep(p.steps, tidyStep(step)), form?.step ? `${step.name.trim()} saved` : `${step.name.trim()} added`)) {
            setExtraDay(0);
            setForm(null);
          }
        }}
        onRemove={
          form?.step &&
          (() => {
            const gone = form.step!;
            void saveSteps(p.steps.filter((s) => s.id !== gone.id), `${gone.name} removed`).then((ok) => ok && setForm(null));
          })
        }
      />
      <ProcedureForm
        open={!!dialog}
        procedure={p}
        copying={dialog === 'copy'}
        onClose={() => setDialog(null)}
        onSave={async (fields) => {
          if (dialog === 'edit') {
            const why = await save(fields, 'Saved');
            if (!why) setDialog(null);
            return why;
          }
          try {
            const [copy] = await addProcedures([{ ...fields, steps: p.steps }]);
            await lab.refresh();
            setDialog(null);
            goTo(`/procedure/${copy!.id}`);
            return null;
          } catch (e) {
            return friendlyError(e, RULES);
          }
        }}
      />
      {confirmDialog}
    </div>
  );
}

function StepLine({
  step: s,
  parts,
  role,
  may,
  order,
  onOpen,
  onMove,
  onConfirm,
}: {
  step: Step;
  parts: string[];
  role: string;
  may: boolean;
  order: boolean;
  onOpen: () => void;
  onMove: (by: -1 | 1) => void;
  onConfirm: () => void;
}) {
  const [open, setOpen] = useState(false);
  const standard = s.kind === 'standard';
  const about = [
    standard && `${s.volume_ul} µL`,
    standard && role.toLowerCase(),
    s.some && 'only some samples',
    s.kind === 'ase' && s.method && `Method ${s.method}`,
    s.kind === 'ase' && s.sequence && `sequence ${s.sequence}`,
  ].filter(Boolean);
  return (
    <div className="ex-line" data-kind={s.kind} data-tone={standard ? 'pink' : undefined} data-read={!s.confirm || undefined}>
      <div className="ex-line__row">
        <button type="button" className="ex-line__main" aria-expanded={may ? undefined : open} onClick={() => (may ? onOpen() : setOpen(!open))}>
          <StepIcon step={s} />
          <span className="ex-line__text">
            <strong>{s.name}</strong>
            {about.length > 0 && <small>{about.join(' · ')}</small>}
          </span>
          <PartPill parts={parts} part={s.part} />
        </button>
        {may && order ? (
          <>
            <IconButton icon={ChevronUp} label={`Move ${s.name} up`} className="hh-button--bare" onClick={() => onMove(-1)} />
            <IconButton icon={ChevronDown} label={`Move ${s.name} down`} className="hh-button--bare" onClick={() => onMove(1)} />
          </>
        ) : (
          <button
            type="button"
            className="ex-confirm"
            aria-pressed={s.confirm}
            disabled={!may || standard}
            aria-label={`The operator confirms: ${s.name}`}
            title={standard ? 'Standards are always confirmed' : s.confirm ? 'Confirmed by the operator' : 'Only an instruction'}
            onClick={onConfirm}
          >
            <CircleCheckBig aria-hidden="true" />
          </button>
        )}
      </div>
      {open && !may && <p className="ex-how">{s.how || 'No instructions yet.'}</p>}
    </div>
  );
}
