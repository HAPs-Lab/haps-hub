import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { recordName, type CalendarEntry, type VocabEntry } from 'core/data';
import { Button, HistoryPanel, IconButton, Notice, PendingBar, Pick, Segmented, type Tone } from 'core/ui';
import { Archive, Check, History, MinusCircle, Plus, X } from 'core/ui/icons';
import { Item } from './Item';
import { covering, entryText, onCalendar, quartersText, shown, type EntryChange, type EntryPlace, type NetworkYear } from './logic';
import { cellId, type Spot } from './spots';

const STATUS_TONES: Record<string, Tone> = { planned: 'blue', executed: 'green' };

/**
 * The small box that opens at a quarter or comment: add, change, approve and see the
 * history without leaving the calendar. Not modal: the page behind stays in use. On
 * phones it sits at the bottom of the screen.
 */
export function CalendarBox({
  spot,
  row,
  samplers,
  statuses,
  editable,
  onClose,
  onDismiss,
  onAdd,
  onSave,
  unsaved,
  onNote,
  onReviewed,
}: {
  spot: Spot;
  row: NetworkYear;
  samplers: string[];
  statuses: VocabEntry[];
  editable: boolean;
  /** Closed on purpose: focus goes back to the quarter. */
  onClose: () => void;
  /** Closed by clicking elsewhere. */
  onDismiss: () => void;
  onAdd: (place: EntryPlace) => Promise<string | null>;
  onSave: (place: EntryPlace, change: EntryChange) => Promise<string | null>;
  /** A comment that could not be saved, and why. */
  unsaved?: { note: string; problem: string };
  onNote: (note: string | null) => void;
  /** After approving, denying or restoring. */
  onReviewed: () => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [history, setHistory] = useState(false);
  const { project, year, note } = row;
  const { quarter } = spot;
  const title = `${project.code} ${year}, ${quarter === null ? 'comment' : `Q${quarter}`}`;

  usePlace(box, cellId(spot));
  useLeave(box, onClose, onDismiss);
  useEffect(() => {
    // Straight to typing, except on phones when there is something to read: the keyboard would cover it.
    const field = box.current?.querySelector('textarea');
    const reading = !!field?.value && window.matchMedia('(pointer: coarse)').matches;
    (field && !reading ? field : box.current)?.focus({ preventScroll: true });
  }, []);

  const records = quarter === null ? [] : covering(row.entries, quarter);
  const present = records.filter(shown);
  const missing = samplers.filter((s) => !records.some((e) => e.sampler === s && onCalendar(e)));
  const inHistory = quarter === null ? (note ? [note] : []) : records;
  const table = quarter === null ? 'calendar_notes' : 'calendar_entries';
  const nameOf = (record: object) => recordName(record as Record<string, unknown>, { [project.id]: project.code });

  const pending = (record: { id: string; needs_review: boolean; updated_at: string }) =>
    record.needs_review && (
      <PendingBar
        key={record.updated_at}
        app="calendar"
        table={table}
        recordId={record.id}
        name={nameOf(record)}
        onDone={(gone) => {
          // A new comment that was denied leaves nothing to show.
          if (gone && quarter === null) onDismiss();
          onReviewed();
        }}
      />
    );

  return (
    <div ref={box} className="cl-box" role="dialog" aria-label={title} tabIndex={-1}>
      <header className="cl-box__head">
        <h3>{title}</h3>
        <IconButton small icon={X} label="Close" className="hh-button--bare" onClick={onClose} />
      </header>
      {error && <Notice kind="error">{error}</Notice>}

      {unsaved && <Notice kind="error">Not saved. {unsaved.problem}</Notice>}
      {quarter === null &&
        (editable ? (
          <CommentEditor name={title} saved={note?.note ?? ''} typed={unsaved?.note} onSave={onNote} onDone={onClose} />
        ) : (
          <p>{note?.note ?? <span className="hh-muted">Cleared</span>}</p>
        ))}
      {quarter === null && note && pending(note)}

      {present.map((e) => (
        <EntryEditor
          key={e.id}
          entry={e}
          statuses={statuses}
          editable={editable && onCalendar(e)}
          onChange={(change) => void onSave(e, change).then(setError)}
        >
          {pending(e)}
        </EntryEditor>
      ))}
      {quarter !== null && !editable && present.length === 0 && <p className="hh-muted">Nothing here.</p>}
      {quarter !== null && editable && missing.length > 0 && (
        <div className="hh-row">
          {missing.map((sampler) => (
            <Button
              key={sampler}
              small
              icon={Plus}
              onClick={() => void onAdd({ project_id: project.id, year, quarter, sampler }).then(setError)}
            >
              {sampler}
            </Button>
          ))}
        </div>
      )}

      {inHistory.length > 0 && (
        <div className="cl-box__history">
          <Button small className="hh-button--bare" icon={History} aria-expanded={history} onClick={() => setHistory(!history)}>
            History
          </Button>
          {history &&
            inHistory.map((r) => (
              <section key={`${r.id}|${r.updated_at}`} className="hh-stack" aria-label={nameOf(r)}>
                {inHistory.length > 1 && <h4>{nameOf(r)}</h4>}
                <HistoryPanel app="calendar" table={table} recordId={r.id} onRestored={onReviewed} />
              </section>
            ))}
        </div>
      )}
    </div>
  );
}

/** Saved on Enter, on Done and when the box closes; Esc leaves it as it was. */
function CommentEditor({
  name,
  saved,
  typed,
  onSave,
  onDone,
}: {
  name: string;
  saved: string;
  /** What was typed before, if it could not be saved. */
  typed?: string;
  onSave: (note: string | null) => void;
  onDone: () => void;
}) {
  const [text, setText] = useState(typed ?? saved);
  const latest = useRef({ text, saved, onSave, dropped: false });
  useEffect(() => {
    latest.current = { ...latest.current, text, saved, onSave };
  });
  // Every way of closing the box ends here, also opening another quarter.
  useEffect(
    () => () => {
      const now = latest.current;
      const note = now.text.trim().replace(/\s*\n\s*/g, ' ');
      if (!now.dropped && note !== now.saved) now.onSave(note || null);
    },
    [],
  );
  return (
    <div className="hh-field">
      <div className="cl-grow" data-text={text}>
        <textarea
          rows={2}
          aria-label={name}
          placeholder="Comment"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
              e.preventDefault();
              onDone();
            }
            if (e.key === 'Escape') latest.current.dropped = true;
          }}
        />
      </div>
      <div className="hh-row hh-row--end">
        <Button small kind="primary" icon={Check} onClick={onDone}>
          Done
        </Button>
      </div>
    </div>
  );
}

function EntryEditor({
  entry,
  statuses,
  editable,
  onChange,
  children,
}: {
  entry: CalendarEntry;
  statuses: VocabEntry[];
  editable: boolean;
  onChange: (change: EntryChange) => void;
  children: ReactNode;
}) {
  const { sampler, quarter } = entry;
  const ends = [1, 2, 3, 4].filter((q) => q >= quarter);
  return (
    <section className="cl-entry" aria-label={sampler}>
      <div className="cl-entry__line">
        <Item entry={{ ...entry, needs_review: false }} />
        {!editable && <span className="hh-small">{entry.removed ? 'Taken off' : entryText(entry).replace(`${sampler}, `, '')}</span>}
        {editable && (
          <>
            {ends.length > 1 && (
              <select
                className="hh-control"
                aria-label={`Quarters covered by this ${sampler}`}
                value={entry.last_quarter}
                onChange={(e) => onChange({ last_quarter: Number(e.target.value) })}
              >
                {ends.map((last_quarter) => {
                  const text = quartersText({ quarter, last_quarter });
                  return (
                    <option key={last_quarter} value={last_quarter}>
                      {text === 'whole year' ? 'Whole year' : text}
                    </option>
                  );
                })}
              </select>
            )}
            <Pick icon={Archive} tone="orange" on={entry.archive} onClick={() => onChange({ archive: !entry.archive })}>
              Archive
            </Pick>
            <IconButton
              icon={MinusCircle}
              tone="red"
              label={`Take ${sampler} off the calendar`}
              className="hh-button--bare cl-entry__off"
              onClick={() => onChange({ removed: true })}
            />
          </>
        )}
      </div>
      {editable && (
        <Segmented
          label={`Status of this ${sampler}`}
          value={entry.status}
          onChange={(status) => onChange({ status })}
          options={statuses.map((s) => ({ value: s.code, label: s.label, tone: STATUS_TONES[s.code] }))}
        />
      )}
      {children}
    </section>
  );
}

/** Keeps the box right under its quarter, inside the page, also when rows change height. */
function usePlace(box: RefObject<HTMLDivElement | null>, id: string) {
  useLayoutEffect(() => {
    // Asked of the box itself: a ref to the parent is not set yet when the page starts with an open box.
    const parent = box.current?.parentElement;
    const place = () => {
      const cell = document.getElementById(id)?.getBoundingClientRect();
      const around = parent?.getBoundingClientRect();
      if (!cell || !around || !box.current) return;
      const left = Math.max(0, Math.min(cell.left - around.left, around.width - box.current.offsetWidth));
      box.current.style.setProperty('--left', `${left}px`);
      box.current.style.setProperty('--top', `${cell.bottom - around.top}px`);
    };
    place();
    const watch = new ResizeObserver(place);
    if (parent) watch.observe(parent);
    document.getElementById(id)?.scrollIntoView({ block: 'nearest' });
    // Also when it grows: something was added, or the history opened.
    let height = 0;
    const grow = new ResizeObserver(() => {
      const now = box.current?.offsetHeight ?? 0;
      // On phones the box is pinned to the screen: scrolling to it would only lose the quarter.
      const pinned = box.current && getComputedStyle(box.current).position === 'fixed';
      if (now > height && !pinned) box.current?.scrollIntoView({ block: 'nearest' });
      height = now;
    });
    if (box.current) grow.observe(box.current);
    return () => {
      watch.disconnect();
      grow.disconnect();
    };
  }, [box, id]);
}

/** Closes on Esc and on a press elsewhere. Other quarters open their own box instead. */
function useLeave(box: RefObject<HTMLDivElement | null>, onClose: () => void, onDismiss: () => void) {
  const actions = useRef({ onClose, onDismiss });
  useEffect(() => {
    actions.current = { onClose, onDismiss };
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // A question on top of the box is answered first.
      if (e.key === 'Escape' && !document.querySelector('dialog[open]')) actions.current.onClose();
    };
    const onPress = (e: PointerEvent) => {
      const at = e.target as Element;
      if (!box.current?.contains(at) && !at.closest('.cl-cell, [data-keep-box]')) actions.current.onDismiss();
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onPress);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onPress);
    };
  }, [box]);
}
