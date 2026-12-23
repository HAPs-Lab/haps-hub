import { useCallback, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useAuth } from 'core/auth';
import { canEdit, downloadCsv, type VocabEntry } from 'core/data';
import { Button, IconButton, Notice, Segmented, Skeleton, type Tone } from 'core/ui';
import { ArrowDownWideNarrow, ArrowUpNarrowWide, Clock, Download, Plus } from 'core/ui/icons';
import { CalendarBox } from './CalendarBox';
import { Item } from './Item';
import { buildYears, nextYear, shown, toTable, type EntryChange, type EntryPlace } from './logic';
import { cellId, sameSpot, type Spot } from './spots';
import { useCalendar } from './useCalendar';
import { YearCard } from './YearCard';

type Order = 'newest' | 'oldest';
const ORDER_KEY = 'haps-calendar-order';

/** Quiet colours that tell the networks apart, oldest network first; none is a sampler's. */
const NETWORK_TONES: Tone[] = ['teal', 'violet', 'pink', 'cyan'];

/**
 * The whole calendar on one page: every year, a row per network, four quarters across.
 * Clicking a quarter opens a small box next to it; everything is changed there.
 */
export function CalendarPage({ targetId }: { targetId?: string }) {
  const { access } = useAuth();
  const editable = canEdit(access, 'calendar');
  const { data, error, refresh, addEntry, saveEntry, saveNote } = useCalendar();
  const [thisYear] = useState(() => new Date().getFullYear());
  const [order, setOrder] = useState<Order>(() => (localStorage.getItem(ORDER_KEY) === 'oldest' ? 'oldest' : 'newest'));
  // Undefined until something is opened or closed: then the linked record decides.
  const [picked, setPicked] = useState<Spot | null | undefined>(undefined);

  const [unsaved, setUnsaved] = useState<{ spot: Spot; note: string; problem: string } | null>(null);

  // Years kept on screen without anything in them, until the page is reloaded or left.
  const [added, setAdded] = useState<ReadonlySet<number>>(new Set());
  const addButton = useRef<HTMLButtonElement>(null);

  const years = useMemo(() => {
    if (!data) return [];
    const newest = buildYears(data.projects, data.entries, data.notes, thisYear, added);
    return order === 'newest' ? newest : newest.reverse();
  }, [data, thisYear, order, added]);
  const next = years.length > 0 ? nextYear(years) : null;
  const samplers = useMemo(() => data?.samplers.map((s) => s.code) ?? [], [data?.samplers]);
  const tones = useMemo(
    () => Object.fromEntries((data?.projects ?? []).map((p, i) => [p.id, NETWORK_TONES[i % NETWORK_TONES.length]!])),
    [data?.projects],
  );

  const rows = years.flatMap((y) => y.networks);
  const waiting = rows.flatMap(({ project, year, entries, note }): Spot[] => [
    ...entries
      .filter((e) => shown(e) && e.needs_review)
      .map((e) => ({ projectId: project.id, year, quarter: e.quarter })),
    ...(note?.needs_review ? [{ projectId: project.id, year, quarter: null }] : []),
  ]);
  const linked = rows.flatMap(({ project, year, entries, note }): Spot[] => {
    const entry = entries.find((e) => e.id === targetId);
    if (entry) return [{ projectId: project.id, year, quarter: entry.quarter }];
    return note && note.id === targetId ? [{ projectId: project.id, year, quarter: null }] : [];
  })[0];
  const spot = picked === undefined ? linked : picked;
  const open = spot && rows.find((r) => r.project.id === spot.projectId && r.year === spot.year);

  const toggle = useCallback((next: Spot) => setPicked((now) => (now && sameSpot(now, next) ? null : next)), []);
  function close() {
    setPicked(null);
    if (spot) document.getElementById(cellId(spot))?.focus({ preventScroll: true });
  }
  /** What is on screen stays there while people work, also if they empty the last year. */
  const keepYears = () => setAdded((now) => new Set([...now, ...years.map((y) => y.year)]));
  function addYear() {
    if (next === null) return;
    flushSync(() => setAdded((now) => new Set([...now, next])));
    addButton.current?.scrollIntoView({ block: 'nearest' });
  }
  const removeYear = useCallback((year: number) => {
    setAdded((now) => new Set([...now].filter((y) => y !== year)));
    addButton.current?.focus({ preventScroll: true });
  }, []);
  function changeEntry(place: EntryPlace, change: EntryChange) {
    keepYears();
    return saveEntry(place, change);
  }

  /** Comments are saved as their box closes. If that fails, it opens again with what was typed. */
  async function keepNote(at: Spot, note: string | null) {
    setUnsaved(null);
    keepYears();
    const problem = await saveNote(at.projectId, at.year, note);
    if (!problem) return;
    setUnsaved({ spot: at, note: note ?? '', problem });
    setPicked(at);
  }
  function openNextWaiting() {
    const at = spot ? waiting.findIndex((w) => sameSpot(w, spot)) : -1;
    setPicked(waiting[(at + 1) % waiting.length]);
  }

  // Where the new year will appear.
  const addCard = editable && next !== null && (
    <button key="add" ref={addButton} type="button" className="cl-add" onClick={addYear}>
      <Plus aria-hidden="true" />
      <span className="hh-text">Add {next}</span>
    </button>
  );

  if (error && !data) return <Notice kind="error">{error}</Notice>;
  if (!data) return <Skeleton rows={8} />;

  return (
    <div className="hh-stack">
      <div className="hh-title">
        <h1>Calendar</h1>
        <div className="hh-row">
          {waiting.length > 0 && (
            <Button icon={Clock} kind="soft" tone="amber" data-keep-box onClick={openNextWaiting}>
              {waiting.length} waiting
            </Button>
          )}
          <Segmented
            label="Order of the years"
            value={order}
            compact
            onChange={(o) => {
              setOrder(o);
              setPicked(null);
              localStorage.setItem(ORDER_KEY, o);
            }}
            options={[
              { value: 'newest', label: 'Newest first', icon: ArrowDownWideNarrow },
              { value: 'oldest', label: 'Oldest first', icon: ArrowUpNarrowWide },
            ]}
          />
          <IconButton
            icon={Download}
            label="Save as a file for Excel"
            onClick={() => downloadCsv('gaps-calendar.csv', toTable(years))}
          />
        </div>
      </div>
      {error && <Notice kind="error">{error}</Notice>}
      <Legend samplers={samplers} statuses={data.statuses} />
      <div className="cl-wrap">
        <div className="cl-years">
          <div className="cl-head" aria-hidden="true">
            {[1, 2, 3, 4].map((q) => (
              <span key={q}>Q{q}</span>
            ))}
          </div>
          {order === 'newest' && addCard}
          {years.map(({ year, networks, blank }) => (
            <YearCard
              key={year}
              year={year}
              networks={networks}
              samplers={samplers}
              tones={tones}
              isNow={year === thisYear}
              editable={editable}
              open={spot?.year === year ? spot : undefined}
              onOpen={toggle}
              onRemove={blank && editable ? removeYear : undefined}
            />
          ))}
          {order === 'oldest' && addCard}
        </div>
        {spot && open && (
          <CalendarBox
            key={cellId(spot)}
            spot={spot}
            row={open}
            samplers={samplers}
            statuses={data.statuses}
            editable={editable}
            onClose={close}
            onDismiss={() => setPicked(null)}
            onAdd={addEntry}
            onSave={changeEntry}
            unsaved={unsaved && sameSpot(unsaved.spot, spot) ? unsaved : undefined}
            onNote={(note) => void keepNote(spot, note)}
            onReviewed={() => {
              keepYears();
              refresh();
            }}
          />
        )}
      </div>
    </div>
  );
}

function Legend({ samplers, statuses }: { samplers: string[]; statuses: VocabEntry[] }) {
  return (
    <ul className="cl-legend" aria-label="What the colours mean">
      {samplers.map((s) => (
        <li key={s}>
          <Item entry={{ sampler: s, archive: false, status: 'executed' }} />
        </li>
      ))}
      <li>
        <Item entry={{ sampler: 'PUF', archive: true, status: 'executed' }} />
        archive
      </li>
      {statuses.map((s) => (
        <li key={s.code}>
          <span className="cl-item cl-item--key" data-tone="stone" data-status={s.code}>
            <span className="hh-text">{s.label}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}
