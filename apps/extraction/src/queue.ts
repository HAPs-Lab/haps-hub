/**
 * What was entered and is not saved yet. Every entry goes through here, with or without a
 * connection: it is kept on this device first and sent after. No screens, storage or
 * database calls in this file, so that all of it can be tested.
 */
import type { BatchEntry, EntryValues } from 'core/data';

/** One box of the batch sheet: a step of a sample, or of the whole batch without a sample. */
export interface Box {
  batch_id: string;
  item_id: string | null;
  step_id: string;
}
export const boxKey = (b: Box) => `${b.batch_id}/${b.item_id ?? ''}/${b.step_id}`;

export const EMPTY: EntryValues = {
  result: null, volume_ul: null, standard_id: null, vial: null, method: null, comment: null, done_on: null, person_id: null,
};
const FIELDS = Object.keys(EMPTY) as (keyof EntryValues)[];

export interface Waiting {
  key: string;
  box: Box;
  /** The box as it should be. */
  values: EntryValues;
  /** The box as it was in the database when it was changed here. */
  base: EntryValues;
  /** Goes up with every change, to notice changes made while sending. */
  rev: number;
  /** When it was entered. */
  at: string;
  /** Was sent at least once, and the answer may have been lost on the way. */
  tried: boolean;
  /**
   * clash: someone else entered something different; `theirs` says what.
   * refused: the database cannot save it; `error` says why.
   */
  state: 'waiting' | 'clash' | 'refused';
  theirs?: BatchEntry;
  error?: string;
  /** After a clash: my value, when the other one was right. */
  not_kept?: Partial<EntryValues>;
}
export type Queue = ReadonlyMap<string, Waiting>;

export function valuesOf(row: EntryValues | null | undefined): EntryValues {
  return row ? (Object.fromEntries(FIELDS.map((f) => [f, row[f] ?? null])) as unknown as EntryValues) : EMPTY;
}

/** The same in everything, also who and when. An empty box is empty, whoever emptied it. */
export function isSame(a: EntryValues, b: EntryValues): boolean {
  return (a.result === null && b.result === null) || FIELDS.every((f) => (a[f] ?? null) === (b[f] ?? null));
}

/** Changes a box. `saved` is what the database has, as far as this device knows. */
export function put(queue: Queue, box: Box, values: EntryValues, saved: EntryValues | null | undefined, at: string): Queue {
  const key = boxKey(box);
  const before = queue.get(key);
  const next = new Map(queue);
  const base = before ? before.base : valuesOf(saved);
  // Back to how it was before anything was sent: nothing to save.
  if (isSame(values, base) && !before?.tried) next.delete(key);
  else next.set(key, { key, box, values, base, rev: (before?.rev ?? 0) + 1, at, tried: before?.tried ?? false, state: 'waiting' });
  return next;
}

export type Answer =
  | { status: 'saved'; row: BatchEntry }
  | { status: 'clash'; row: BatchEntry }
  | { status: 'refused'; error: string }
  /** Two devices at the very same moment: send it once more. */
  | { status: 'again' };

/** Takes in the answers of the database to what was sent. */
export function settle(queue: Queue, sent: Waiting[], answers: Answer[]): Queue {
  const next = new Map(queue);
  sent.forEach((s, i) => {
    const now = next.get(s.key);
    const answer = answers[i];
    if (!now || !answer || answer.status === 'again') return;
    const changedMeanwhile = now.rev !== s.rev;
    if (answer.status === 'saved') {
      const base = valuesOf(answer.row);
      if (!changedMeanwhile || isSame(now.values, base)) next.delete(s.key);
      else next.set(s.key, { ...now, base, tried: false, not_kept: undefined });
    } else if (answer.status === 'clash') {
      next.set(s.key, { ...now, state: 'clash', theirs: answer.row, tried: false });
    } else if (answer.status === 'refused' && !changedMeanwhile) {
      next.set(s.key, { ...now, state: 'refused', error: answer.error, tried: false });
    }
  });
  return next;
}

/** Marks what is about to be sent, before it is: if the answer is lost, it may be saved already. */
export function markTried(queue: Queue, keys: string[]): Queue {
  const next = new Map(queue);
  for (const key of keys) {
    const w = next.get(key);
    if (w) next.set(key, { ...w, tried: true });
  }
  return next;
}

/** The person decided which of two values is right. The other one stays on record either way. */
export function decide(queue: Queue, key: string, right: 'mine' | 'theirs', at: string): Queue {
  const w = queue.get(key);
  if (!w?.theirs) return queue;
  const theirs = valuesOf(w.theirs);
  const next = new Map(queue);
  next.set(key, {
    ...w,
    base: theirs,
    rev: w.rev + 1,
    at,
    state: 'waiting',
    theirs: undefined,
    ...(right === 'theirs' ? { values: theirs, not_kept: w.values } : {}),
  });
  return next;
}

export function discard(queue: Queue, key: string): Queue {
  const next = new Map(queue);
  next.delete(key);
  return next;
}

/** What can be sent now, in the order it was entered. */
export function toSend(queue: Queue): Waiting[] {
  return [...queue.values()].filter((w) => w.state === 'waiting').sort((a, b) => a.at.localeCompare(b.at));
}

/** What save_entries() in the database expects. */
export function payload(w: Waiting) {
  return { entry: { ...w.box, ...w.values }, base: w.base.result ? w.base : null, not_kept: w.not_kept ?? null };
}

/** A box as it shows on the screen: what is saved, or what waits to be. */
export interface Shown {
  values: EntryValues;
  row?: BatchEntry;
  waiting?: Waiting;
}

/** Every filled box by its key: what the database has, with what waits on top. */
export function overlay(rows: Iterable<BatchEntry>, queue: Queue): Map<string, Shown> {
  const shown = new Map<string, Shown>();
  for (const row of rows) shown.set(boxKey(row), { values: valuesOf(row), row });
  for (const w of queue.values()) shown.set(w.key, { ...shown.get(w.key), values: w.values, waiting: w });
  for (const [key, s] of shown) if (!s.values.result) shown.delete(key);
  return shown;
}

/**
 * The newest of what is known here and what just came: an older answer that arrives late
 * never replaces a newer one. The times of the database sort as text.
 */
export function mergeRows(known: ReadonlyMap<string, BatchEntry>, came: BatchEntry[]): Map<string, BatchEntry> {
  const next = new Map(known);
  for (const row of came) {
    const old = next.get(boxKey(row));
    if (!old || old.updated_at <= row.updated_at) next.set(boxKey(row), row);
  }
  return next;
}

/** What earlier windows of this app left behind on this device, the newest for each box. */
export function adopt(queue: Queue, left: Waiting[]): Queue {
  const next = new Map(queue);
  for (const w of left) {
    const mine = next.get(w.key);
    if (!mine || mine.at < w.at) next.set(w.key, w);
  }
  return next;
}
