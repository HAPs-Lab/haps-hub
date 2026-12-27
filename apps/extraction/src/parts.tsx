import { useState, type ReactNode } from 'react';
import { addDays, shortDay, today, type Step } from 'core/data';
import { DateField, IconButton, type Tone } from 'core/ui';
import { BookOpen, ChevronLeft, ChevronRight, X } from 'core/ui/icons';
import { parseVolume, type Sheet } from './logic';
import { samplerTone, STEP_ICONS } from './looks';

export const SamplerPill = ({ sampler }: { sampler: string }) => (
  <span className="ex-sampler" data-tone={samplerTone(sampler)}>
    {sampler}
  </span>
);

const PART_TONES: Tone[] = ['cyan', 'lime', 'orange', 'violet'];
/** The part of the sample a step is about; nothing for the whole sample. */
export function PartPill({ parts, part, short }: { parts: string[]; part: number; short?: boolean }) {
  if (!part) return null;
  const name = parts[part - 1] ?? `Part ${part}`;
  return (
    <span className="ex-part" data-tone={PART_TONES[(part - 1) % PART_TONES.length]}>
      {short ? name.split(' · ')[0] : name}
    </span>
  );
}

export function StepIcon({ step }: { step: Pick<Step, 'kind' | 'confirm'> }) {
  const Icon = step.confirm ? STEP_ICONS[step.kind] : BookOpen;
  return (
    <span className="ex-icon" aria-hidden="true">
      <Icon />
    </span>
  );
}

/** A bar per step, grouped by day: how far a batch is. */
export function Strip({ sheet }: { sheet: Sheet }) {
  return (
    <span className="ex-strip" aria-hidden="true">
      {sheet.days.map((day) => (
        <span key={day}>
          {sheet.toConfirm
            .filter((s) => s.day === day && !s.some)
            .map((s) => (
              <i
                key={s.id}
                data-off={!!sheet.off(s) || undefined}
                data-kind={s.kind}
                style={{ '--p': `${sheet.ready(s) ? 100 : (sheet.filled(s).length / sheet.items.length) * 100}%` } as object}
              />
            ))}
        </span>
      ))}
    </span>
  );
}

export function YearStepper({ year, onChange }: { year: number; onChange: (year: number) => void }) {
  return (
    <span className="ex-year">
      <IconButton icon={ChevronLeft} label="Year before" className="hh-button--bare" onClick={() => onChange(year - 1)} />
      <strong aria-live="polite">{year}</strong>
      <IconButton icon={ChevronRight} label="Next year" className="hh-button--bare" onClick={() => onChange(year + 1)} />
    </span>
  );
}

/** Two likely days as buttons, and any other one from a calendar. */
export function DayPick({ label, day, near, onChange }: { label: string; day: string; near: 'before' | 'after'; onChange: (day: string) => void }) {
  const now = today();
  const other = near === 'after' ? { text: 'Tomorrow', day: addDays(now, 1) } : { text: 'Yesterday', day: addDays(now, -1) };
  const far = day !== now && day !== other.day;
  return (
    <div className="ex-days" role="group" aria-label={label}>
      {[{ text: 'Today', day: now }, other].map((d) => (
        <button key={d.day} type="button" className="ex-opt" aria-pressed={day === d.day} onClick={() => onChange(d.day)}>
          <strong>{d.text}</strong>
          <small>{shortDay(d.day)}</small>
        </button>
      ))}
      <span className="ex-otherday" data-on={far || undefined}>
        <DateField label={`${label}: another day`} day={far ? day : null} start={day} onChange={(v) => v.day && onChange(v.day)} />
      </span>
    </div>
  );
}

/** A volume, saved when the field is left; anything else puts the old one back. */
export function VolumeField({ value, label = 'Volume', onChange }: { value: number | null; label?: string; onChange: (value: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const shown = draft ?? (value === null ? '' : String(value));
  function done() {
    const n = parseVolume(shown);
    setDraft(null);
    if (n !== null && n !== value) onChange(n);
  }
  return (
    <label className="ex-volume">
      <input
        inputMode="decimal"
        aria-label={`${label} in µL`}
        value={shown}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={done}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur();
          if (e.key === 'Escape') setDraft(null);
        }}
      />
      <span>µL</span>
    </label>
  );
}

/** Same for a short text, such as the number of the ASE method. */
export function MethodField({ value, onChange }: { value: string | null; onChange: (value: string | null) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <label className="ex-volume">
      <span>Method</span>
      <input
        inputMode="numeric"
        value={draft ?? value ?? ''}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => {
          if (draft !== null && draft.trim() !== (value ?? '')) onChange(draft.trim() || null);
          setDraft(null);
        }}
        onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
      />
    </label>
  );
}

/** A chosen sample that can be taken out again. */
export function Chosen({ tone, onRemove, children }: { tone?: Tone; onRemove?: () => void; children: ReactNode }) {
  return onRemove ? (
    <button type="button" className="ex-chosen" data-tone={tone} title="Take out" onClick={onRemove}>
      {children}
      <X aria-hidden="true" />
    </button>
  ) : (
    <span className="ex-chosen" data-tone={tone}>
      {children}
    </span>
  );
}
