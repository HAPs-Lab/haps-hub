import { useState } from 'react';
import type { Step, StepKind } from 'core/data';
import { Button, Checkbox, Dialog, Notice, Pick, Segmented } from 'core/ui';
import { Check, ListPlus, Pencil, Plus, Trash2 } from 'core/ui/icons';
import { useLab } from './context';
import { newStepId, stepProblem } from './logic';
import { STEP_ICONS } from './looks';
import { VolumeField } from './parts';

const KINDS: { value: StepKind; label: string }[] = [
  { value: 'check', label: 'Step' },
  { value: 'standard', label: 'Standard' },
  { value: 'ase', label: 'ASE run' },
];

interface Props {
  /** The step to change; a new one without it. */
  step?: Step;
  parts: string[];
  /** How many days there are to choose from. */
  days: number;
  /** Day of a new step. */
  day: number;
  onClose: () => void;
  onSave: (step: Step) => Promise<void> | void;
  onRemove?: () => void;
}

export function StepForm({ open, title, ...props }: Props & { open: boolean; title: string }) {
  return (
    <Dialog open={open} onClose={props.onClose} title={title} icon={props.step ? Pencil : ListPlus}>
      <Form {...props} />
    </Dialog>
  );
}

function Form({ step, parts, days, day, onClose, onSave, onRemove }: Props) {
  const { roles } = useLab();
  const [s, setS] = useState<Step>(() => step ?? { id: newStepId(), day, part: 0, kind: 'check', confirm: true, name: '' });
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const change = (c: Partial<Step>) => {
    setProblem(null);
    setS((now) => ({ ...now, ...c }));
  };

  return (
    <form
      className="hh-stack"
      onSubmit={(e) => {
        e.preventDefault();
        const why = stepProblem(s);
        if (why) return setProblem(why);
        setBusy(true);
        void Promise.resolve(onSave(s)).finally(() => setBusy(false));
      }}
    >
      <div className="ex-three" role="group" aria-label="Kind of step">
        {KINDS.map((k) => (
          <Pick key={k.value} icon={STEP_ICONS[k.value]} tone={k.value === 'standard' ? 'pink' : undefined} on={s.kind === k.value} onClick={() => change({ kind: k.value, role: s.role ?? 'surrogate' })}>
            {k.label}
          </Pick>
        ))}
      </div>
      <div className="hh-field">
        <label htmlFor="ex-name">Name</label>
        <input id="ex-name" value={s.name} placeholder={s.kind === 'standard' ? 'Recovery mix' : 'What is done'} onChange={(e) => change({ name: e.target.value })} />
      </div>
      {s.kind === 'standard' && (
        <>
          <div className="ex-with">
            <VolumeField value={s.volume_ul ?? null} onChange={(volume_ul) => change({ volume_ul })} />
            <select className="hh-control ex-auto" aria-label="Used as" value={s.role ?? ''} onChange={(e) => change({ role: e.target.value })}>
              {!s.role && <option value="">Used as…</option>}
              {roles
                .filter((r) => r.active || r.code === s.role)
                .map((r) => (
                  <option key={r.code} value={r.code}>
                    {r.label}
                  </option>
                ))}
            </select>
          </div>
          <Checkbox label="Only for some samples" checked={!!s.some} onChange={(some) => change({ some })} />
        </>
      )}
      {s.kind === 'ase' && (
        <div className="ex-with">
          <label className="ex-volume">
            <span>Method</span>
            <input inputMode="numeric" value={s.method ?? ''} onChange={(e) => change({ method: e.target.value })} />
          </label>
          <label className="ex-volume">
            <span>Sequence</span>
            <input inputMode="numeric" value={s.sequence ?? ''} onChange={(e) => change({ sequence: e.target.value })} />
          </label>
        </div>
      )}
      <div className="hh-field">
        <label htmlFor="ex-how">Instructions</label>
        <textarea id="ex-how" rows={3} placeholder="Shown when the step is opened" value={s.how ?? ''} onChange={(e) => change({ how: e.target.value })} />
      </div>
      <div className="ex-with">
        <div className="hh-field">
          <span className="hh-label">Day</span>
          <Segmented label="Day" value={String(s.day)} onChange={(d) => change({ day: Number(d) })} options={Array.from({ length: Math.max(days, s.day) }, (_, i) => ({ value: String(i + 1), label: String(i + 1) }))} />
        </div>
        {parts.length > 0 && (
          <div className="hh-field">
            <span className="hh-label">Part</span>
            <Segmented
              label="Part of the sample"
              value={String(s.part)}
              onChange={(p) => change({ part: Number(p) })}
              options={[{ value: '0', label: 'Whole' }, ...parts.map((p, i) => ({ value: String(i + 1), label: p.split(' · ')[0]! }))]}
            />
          </div>
        )}
      </div>
      {s.kind !== 'standard' && <Checkbox label="The operator confirms this step" checked={s.confirm} onChange={(confirm) => change({ confirm })} />}
      {problem && <Notice kind="error">{problem}</Notice>}
      <div className="hh-row">
        {onRemove ? (
          <Button icon={Trash2} onClick={onRemove}>
            Remove
          </Button>
        ) : (
          <Button onClick={onClose}>Cancel</Button>
        )}
        <span className="hh-grow" />
        <Button type="submit" kind="primary" icon={step ? Check : Plus} disabled={busy}>
          {step ? 'Save' : 'Add'}
        </Button>
      </div>
    </form>
  );
}
