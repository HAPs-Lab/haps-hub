import { useEffect, useState, type KeyboardEvent } from 'react';
import { addDays, addMonths, dayText, monthDays, monthOf, monthText, shortDay, shortTime, today } from '../data/days';
import { Button, IconButton } from './Controls';
import { CalendarDays, Check, ChevronLeft, ChevronRight, Clock, X } from './icons';
import { Popover } from './Popover';

export interface DayValue {
  day: string | null;
  time: string | null;
}

/** A likely day, offered as a button under the calendar. */
export interface QuickDay {
  label: string;
  day: string;
  time?: string | null;
}

const WEEK = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
const two = (n: number) => String(n).padStart(2, '0');
const HOURS = Array.from({ length: 24 }, (_, i) => two(i));
const MINUTES = Array.from({ length: 60 }, (_, i) => two(i));

/**
 * A day, picked in a small calendar; with `withTime` also the hour. `onChange` is called
 * once, when the calendar closes with something new. Esc leaves it as it was.
 */
export function DateField({
  label,
  day,
  time = null,
  withTime,
  start,
  quick = [],
  compact,
  missing,
  disabled,
  otherYear,
  onChange,
}: {
  /** What day it is; read aloud, not shown. */
  label: string;
  day: string | null;
  time?: string | null;
  withTime?: boolean;
  /** Day whose month shows first while there is no day yet. */
  start?: string;
  quick?: QuickDay[];
  /** Two short lines, for lists. */
  compact?: boolean;
  /** Something is expected here. */
  missing?: boolean;
  disabled?: boolean;
  /** Compact only: the year everything around belongs to. Another year is shown. */
  otherYear?: number;
  onChange: (value: DayValue) => void;
}) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const hour = withTime ? shortTime(time) : null;
  const text = day ? [dayText(day), hour].filter(Boolean).join(', ') : 'not entered';
  const extra = compact && day && otherYear && Number(day.slice(0, 4)) !== otherYear ? day.slice(0, 4) : null;
  return (
    <>
      <button
        type="button"
        className={`hh-value${compact ? ' hh-value--compact' : ''}`}
        data-empty={!day || undefined}
        data-missing={(missing && !day) || undefined}
        disabled={disabled}
        aria-haspopup="dialog"
        aria-expanded={!!anchor}
        aria-label={`${label}: ${text}`}
        onClick={(e) => setAnchor(anchor ? null : e.currentTarget)}
      >
        {compact && day ? (
          <>
            <strong>{shortDay(day)}</strong>
            {(extra || hour) && <small>{[extra, hour].filter(Boolean).join(' · ')}</small>}
          </>
        ) : (
          <>
            <CalendarDays aria-hidden="true" />
            {!compact && <span>{day ? dayText(day) : 'Choose'}</span>}
            {!compact && hour && <small>{hour}</small>}
          </>
        )}
      </button>
      {anchor && (
        <Calendar
          anchor={anchor}
          label={label}
          value={{ day, time: hour }}
          withTime={withTime}
          start={start}
          quick={quick}
          onDone={(value) => {
            setAnchor(null);
            if (value && (value.day !== day || value.time !== hour)) onChange(value);
          }}
        />
      )}
    </>
  );
}

function Calendar({
  anchor,
  label,
  value,
  withTime,
  start,
  quick,
  onDone,
}: {
  anchor: HTMLElement;
  label: string;
  value: DayValue;
  withTime?: boolean;
  start?: string;
  quick: QuickDay[];
  /** Null when nothing is to change. */
  onDone: (value: DayValue | null) => void;
}) {
  const [now] = useState(today);
  const [draft, setDraft] = useState(value);
  // The day that the arrow keys move; also decides which month is shown.
  const [at, setAt] = useState(value.day ?? start ?? now);
  const [byKey, setByKey] = useState(false);
  const month = monthOf(at);
  const { blanks, days } = monthDays(month);

  useEffect(() => {
    if (byKey) document.getElementById(`hh-day-${at}`)?.focus();
  }, [at, byKey]);

  function pick(next: DayValue) {
    if (!withTime) return onDone(next);
    setDraft(next);
    if (next.day) setAt(next.day);
  }
  function onKeyDown(e: KeyboardEvent) {
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
    if (!step) return;
    e.preventDefault();
    setByKey(true);
    setAt(addDays(at, step));
  }
  function turn(n: number) {
    setByKey(false);
    setAt(`${addMonths(month, n)}-01`);
  }
  function setTime(hour: string, minute: string) {
    setDraft({ ...draft, time: hour ? `${hour}:${minute || '00'}` : null });
  }
  const [hour = '', minute = ''] = draft.time?.split(':') ?? [];

  return (
    <Popover anchor={anchor} label={label} onClose={(dropped) => onDone(dropped ? null : draft)}>
      <div className="hh-cal__top">
        <IconButton small icon={ChevronLeft} label="Month before" className="hh-button--bare" onClick={() => turn(-1)} />
        <strong aria-live="polite">{monthText(month)}</strong>
        <IconButton small icon={ChevronRight} label="Next month" className="hh-button--bare" onClick={() => turn(1)} />
      </div>
      <div className="hh-cal" onKeyDown={onKeyDown}>
        {WEEK.map((d) => (
          <span key={d} aria-hidden="true">
            {d}
          </span>
        ))}
        {days.map((d, i) => (
          <button
            key={d}
            id={`hh-day-${d}`}
            type="button"
            style={i === 0 ? { gridColumnStart: blanks + 1 } : undefined}
            tabIndex={d === at ? 0 : -1}
            data-autofocus={d === at || undefined}
            data-today={d === now || undefined}
            aria-pressed={d === draft.day}
            aria-label={dayText(d)}
            onClick={() => pick({ ...draft, day: d })}
          >
            {i + 1}
          </button>
        ))}
      </div>
      {quick.length > 0 && (
        <div className="hh-row">
          {quick.map((q) => (
            <button key={q.label} type="button" className="hh-quick" onClick={() => pick({ day: q.day, time: draft.time ?? shortTime(q.time ?? null) })}>
              {q.label}
            </button>
          ))}
        </div>
      )}
      {withTime && (
        <div className="hh-cal__time">
          <Clock aria-hidden="true" />
          <select aria-label="Hour" value={hour} onChange={(e) => setTime(e.target.value, minute)}>
            <option value="">--</option>
            {HOURS.map((h) => (
              <option key={h}>{h}</option>
            ))}
          </select>
          :
          <select aria-label="Minutes" value={minute} disabled={!hour} onChange={(e) => setTime(hour, e.target.value)}>
            <option value="">--</option>
            {MINUTES.map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
        </div>
      )}
      {(withTime || value.day) && (
        <div className="hh-row hh-row--end">
          {(value.day || draft.day) && (
            <Button small icon={X} onClick={() => onDone({ day: null, time: null })}>
              Clear
            </Button>
          )}
          {withTime && (
            <Button small kind="primary" icon={Check} onClick={() => onDone(draft)}>
              Done
            </Button>
          )}
        </div>
      )}
    </Popover>
  );
}
