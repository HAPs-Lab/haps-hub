import { useState } from 'react';
import { friendlyError, shortDay, type BatchSample, type Step } from 'core/data';
import { Avatar, BackLink, Button, Chip, IconButton, Notice, PendingBar, Segmented, Skeleton, useToast } from 'core/ui';
import { Check, FlagTriangleRight, Info, ListChecks, Plus, Table2, Users } from 'core/ui/icons';
import { AboutBatch } from '../AboutBatch';
import { BoxPanel } from '../BoxPanel';
import { useEnter, useLab, useSheet, useWhoText } from '../context';
import { updateBatch } from '../data';
import { FinishBatch } from '../FinishBatch';
import { batchTitle, placeStep, RULES, shortName, tick, tidyStep, type Sheet, type StepSettings } from '../logic';
import { goTo } from '../nav';
import { SamplerPill } from '../parts';
import { boxKey, EMPTY, type Waiting } from '../queue';
import { SheetView } from '../SheetView';
import { StepForm } from '../StepForm';
import { StepsView } from '../StepsView';
import { VialPicker } from '../VialPicker';
import { WhoDialog } from '../WhoDialog';

export function BatchPage({ id, box }: { id: string; box?: { itemId: string | null; stepId: string } }) {
  const { state } = useLab();
  const { sheet, missing } = useSheet(id);
  if (sheet) return <Batch sheet={sheet} box={box} />;
  if (!missing) return <Skeleton rows={5} label="Loading the batch…" />;
  return (
    <Notice>
      {state.online ? 'This batch does not exist.' : 'This batch is not kept on this device, so it needs a connection.'} <a href="#/">See the batches</a>.
    </Notice>
  );
}

/** What is asked for before boxes can be filled in: which vial, and then these samples. */
interface AskVial {
  step: Step;
  then: BatchSample[];
}

function Batch({ sheet, box }: { sheet: Sheet; box?: { itemId: string | null; stepId: string } }) {
  const { lab, state, me, mayEdit, mayReview, who, network, procedure, lastVial } = useLab();
  const { batch, items } = sheet;
  const enter = useEnter();
  const toast = useToast();
  const whoText = useWhoText();
  const finished = !!batch.finished_on;
  const [view, setView] = useState<'steps' | 'sheet'>(finished ? 'sheet' : 'steps');
  // The day and step to go on with, as they were when the page opened: later ones open by hand.
  const [openDays, setOpenDays] = useState<ReadonlySet<number>>(() => new Set([sheet.next?.day ?? sheet.days.at(-1) ?? 1]));
  const [openStep, setOpenStep] = useState<string | null>(() => (finished ? null : (sheet.next?.id ?? null)));
  const [settings, setSettings] = useState<Record<string, Partial<StepSettings>>>({});
  const [panel, setPanel] = useState<{ stepId: string; itemId: string } | null>(() => (box?.itemId ? { stepId: box.stepId, itemId: box.itemId } : null));
  const [ask, setAsk] = useState<AskVial | null>(null);
  const [dialog, setDialog] = useState<'who' | 'finish' | 'about' | 'step' | null>(null);

  const settingsOf = (step: Step): StepSettings => ({ ...sheet.usual(step), ...settings[step.id] });
  const setFor = (step: Step, change: Partial<StepSettings>) => setSettings((s) => ({ ...s, [step.id]: { ...s[step.id], ...change } }));
  const boxOf = (step: Step, item: BatchSample | null) => ({ batch_id: batch.id, item_id: item?.id ?? null, step_id: step.id });

  function fill(step: Step, list: BatchSample[], use: StepSettings) {
    if (step.kind === 'standard' && !use.standard_id) return setAsk({ step, then: list });
    const what = list.length === 1 && items.length > 1 ? shortName(list[0]!) : list.length === items.length ? `all ${list.length} done` : `${list.length} done`;
    enter(
      list.map((item) => ({ box: boxOf(step, item), values: tick(step, use, who) })),
      `${step.name}: ${what}`,
    );
  }

  /** A press on a tile: done, or taken back when it is one's own tick of this day. */
  function pressTile(step: Step, item: BatchSample) {
    const shown = sheet.at(step, item);
    const v = shown?.values;
    const special = v && (v.person_id !== who.person_id || v.done_on !== who.done_on || v.result !== 'done' || v.comment || shown.waiting?.state === 'clash' || shown.row?.needs_review);
    if (finished || !mayEdit || special) return setPanel({ stepId: step.id, itemId: item.id });
    if (v) enter([{ box: boxOf(step, item), values: EMPTY }], `${shortName(item)} taken back`);
    else fill(step, [item], settingsOf(step));
  }

  /** The round tick of a step: everything that is still empty. */
  function pressStep(step: Step) {
    const left = items.filter((i) => !sheet.at(step, i));
    if (finished || !mayEdit || !left.length || sheet.off(step)) return setOpenStep(openStep === step.id ? null : step.id);
    fill(step, left, settingsOf(step));
  }

  async function addStep(step: Step) {
    try {
      await updateBatch(batch, { steps: placeStep(batch.steps, tidyStep(step)) });
      await lab.refresh();
      setOpenDays((d) => new Set(d).add(step.day));
      setOpenStep(step.id);
      setDialog(null);
      toast({ text: `${step.name.trim()} added to this batch` });
    } catch (e) {
      toast({ kind: 'error', text: friendlyError(e, RULES) });
    }
  }

  const stepOf = (stepId: string) => batch.steps.find((s) => s.id === stepId);
  const panelStep = panel && stepOf(panel.stepId);
  const panelItem = panel && items.find((i) => i.id === panel.itemId);
  const clashes = [...state.queue.values()].filter((w) => w.state === 'clash' && w.box.batch_id === batch.id);
  const mayDelete = mayReview || (mayEdit && !finished && batch.created_by === me);

  return (
    <div className="hh-stack ex-batch" data-view={view}>
      <div className="hh-title ex-title">
        <BackLink href="#/" label="All batches" />
        <div className="hh-grow">
          <h1>
            {batchTitle(batch, network(batch.project_id))} <SamplerPill sampler={batch.sampler} />
          </h1>
          <small>{finished ? batch.batch_code : `${procedure(batch.procedure_id)?.title ?? ''} · since ${shortDay(batch.started_on)}`}</small>
        </div>
        <IconButton icon={Info} label="About this batch" onClick={() => setDialog('about')} />
      </div>
      {batch.needs_review && state.online && (
        <PendingBar key={batch.updated_at} app="extraction" table="extraction_batches" recordId={batch.id} name={batch.batch_code} onDone={() => void lab.refresh()} />
      )}
      <div className="hh-row">
        <Segmented
          label="View"
          value={view}
          onChange={setView}
          options={[
            { value: 'steps', label: 'Steps', icon: ListChecks },
            { value: 'sheet', label: 'Sheet', icon: Table2 },
          ]}
        />
        <span className="hh-grow" />
        {finished ? (
          <Chip icon={Check} tone="green">
            Finished
          </Chip>
        ) : (
          mayEdit && (
            <button type="button" className="hh-pick ex-who" title="Name and day for what you tick" onClick={() => setDialog('who')}>
              <Avatar name={whoText.name} initials={whoText.initials} size="sm" tone="orange" />
              <span className="hh-text">{whoText.day}</span>
            </button>
          )
        )}
      </div>

      {clashes.map((w) => (
        <Clash key={w.key} waiting={w} sheet={sheet} />
      ))}

      {view === 'sheet' ? (
        <SheetView sheet={sheet} onOpen={(step, item) => setPanel({ stepId: step.id, itemId: item.id })} />
      ) : (
        <StepsView
          sheet={sheet}
          mayEdit={mayEdit && !finished}
          openDays={openDays}
          openStep={openStep}
          settingsOf={settingsOf}
          onDay={(day) =>
            setOpenDays((d) => {
              const next = new Set(d);
              if (!next.delete(day)) next.add(day);
              return next;
            })
          }
          onStep={(step) => setOpenStep(openStep === step.id ? null : step.id)}
          onAll={pressStep}
          onTile={pressTile}
          onDetails={(step, item) => setPanel({ stepId: step.id, itemId: item.id })}
          onSettings={(step, change) => {
            setFor(step, change);
            if (sheet.filled(step).length) toast({ text: 'From now on. What is ticked stays as it is' });
          }}
          onVial={(step) => setAsk({ step, then: [] })}
          onLast={(step) => {
            const last = lastVial(step.name);
            if (last) setFor(step, { standard_id: last.standard_id, vial: last.vial });
          }}
          onOff={(step) => enter([{ box: boxOf(step, null), values: { ...EMPTY, ...who, result: 'not_used' } }], `${step.name}: not used`)}
          onUse={(step) => enter([{ box: boxOf(step, null), values: EMPTY }], `${step.name} is used again`)}
        />
      )}

      {mayEdit && !finished && view === 'steps' && (
        <div className="hh-row">
          <Button icon={Plus} disabled={!state.online} title={state.online ? undefined : 'Needs a connection'} onClick={() => setDialog('step')}>
            Step
          </Button>
          <span className="hh-grow" />
          <Button
            icon={FlagTriangleRight}
            kind={sheet.next ? 'plain' : 'primary'}
            disabled={!state.online}
            title={state.online ? undefined : 'Needs a connection'}
            onClick={() => setDialog('finish')}
          >
            Finish batch
          </Button>
        </div>
      )}

      {panelStep && panelItem && (
        <BoxPanel
          key={boxKey(boxOf(panelStep, panelItem))}
          sheet={sheet}
          step={panelStep}
          item={panelItem}
          usual={settingsOf(panelStep)}
          mayEdit={mayEdit}
          onClose={() => setPanel(null)}
          onSave={(values) => {
            enter([{ box: boxOf(panelStep, panelItem), values }], values.result ? `${shortName(panelItem)} saved` : `${shortName(panelItem)} taken back`);
            setPanel(null);
          }}
        />
      )}
      <VialPicker
        step={ask?.step ?? null}
        onClose={() => setAsk(null)}
        onPicked={(standard_id, vial) => {
          const { step, then } = ask!;
          setAsk(null);
          setFor(step, { standard_id, vial });
          if (then.length) fill(step, then, { ...settingsOf(step), standard_id, vial });
        }}
      />
      <WhoDialog open={dialog === 'who'} onClose={() => setDialog(null)} />
      <FinishBatch sheet={sheet} open={dialog === 'finish'} onClose={() => setDialog(null)} onDone={() => setView('sheet')} />
      <AboutBatch sheet={sheet} open={dialog === 'about'} mayDelete={mayDelete} onClose={() => setDialog(null)} onGone={() => goTo('#/')} />
      <StepForm
        open={dialog === 'step'}
        title="Step only for this batch"
        parts={batch.parts}
        days={Math.max(...batch.steps.map((s) => s.day), 1)}
        day={Math.max(...openDays, 1)}
        onClose={() => setDialog(null)}
        onSave={addStep}
      />
    </div>
  );
}

/** Two people entered something different in the same box: which one is right? */
function Clash({ waiting: w, sheet }: { waiting: Waiting; sheet: Sheet }) {
  const { lab, vialName, person } = useLab();
  const toast = useToast();
  const step = sheet.batch.steps.find((s) => s.id === w.box.step_id);
  const item = sheet.items.find((i) => i.id === w.box.item_id);
  const say = (v: Waiting['values']) =>
    [
      v.result === null ? 'empty' : v.result === 'done' ? (step?.kind === 'check' ? 'done' : '') : v.result.replace('_', ' '),
      v.volume_ul && `${v.volume_ul} µL`,
      vialName(v.standard_id, v.vial),
      v.method && `method ${v.method}`,
      v.comment && `“${v.comment}”`,
    ].filter(Boolean).join(', ');
  const them = person(w.theirs?.updated_by ?? null)?.full_name ?? 'someone else';
  const pick = (right: 'mine' | 'theirs') => {
    lab.decide(w.key, right);
    toast({ text: 'Both stay in the history' });
  };
  return (
    <div className="ex-clash" data-tone="amber" role="alert">
      <strong>
        <Users aria-hidden="true" />
        {[item && shortName(item), step?.name].filter(Boolean).join(', ')}: which one is right?
      </strong>
      <div className="hh-row">
        <Button onClick={() => pick('mine')}>{say(w.values)} · you</Button>
        <Button onClick={() => pick('theirs')}>
          {say({ ...EMPTY, ...w.theirs })} · {them}
        </Button>
      </div>
    </div>
  );
}

