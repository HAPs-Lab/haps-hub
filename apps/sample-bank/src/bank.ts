import { createContext, useCallback, useContext, useMemo, useRef } from 'react';
import { SAMPLE_EVENT_LABELS, shortDay, today, type Person, type PersonWithDetails, type Project, type Sample, type SampleEventKind, type SampleRow, type Site, type VocabEntry } from 'core/data';
import { useLoad, useToast } from 'core/ui';
import { addEvents, changeAnswer, fetchEvents, isAnswer, takeBack, updateEvent, updateSample, type Answer, type EventDraft, type SampleChange, type Undo } from './data';
import { BANK_RULES, bankError, plural } from './logic';

/** Which part of the bank is on screen; the same in Shipments and Table. */
export interface Scope {
  projectId: string;
  year: number;
  /** Empty for all. */
  sampler: string;
}

export interface Bank {
  projects: Project[];
  sites: Site[];
  /** Lab members, for "who". */
  staff: Person[];
  samplers: string[];
  places: VocabEntry[];
  reasons: VocabEntry[];
  /** The signed-in person. */
  me: string | null;
  mayEdit: boolean;
  site: (id: string | null) => Site | undefined;
  contactsOf: (siteId: string) => PersonWithDetails[];
  regionsOf: (projectId: string) => VocabEntry[];
  siteTypeName: (site: Site) => string;
  personName: (id: string | null) => string;
  /** "Freezer 22" */
  placeName: (code: string | null) => string;
  reasonName: (code: string | null) => string;
  /** The freezer used last for this kind of thing. */
  usualPlace: (event: SampleEventKind) => string | null;
  scope: Scope;
  setScope: (change: Partial<Scope>) => void;
  /** Samples chosen for doing something with all of them, also across pages. */
  chosen: ReadonlyMap<string, SampleRow>;
  choose: (rows: SampleRow[], on?: boolean) => void;
  chooseNone: () => void;
  /** Goes up with every save, so that what is on screen is fetched again. */
  version: number;
  changed: () => void;
}

export const BankContext = createContext<Bank | null>(null);

export function useBank(): Bank {
  const bank = useContext(BankContext);
  if (!bank) throw new Error('useBank must be used inside the BankContext');
  return bank;
}

const PLACE_KEY = 'haps-bank-place';
/** The freezer used last on this device, for the same kind of thing; only if it is still in the list. */
export function lastPlace(event: SampleEventKind, places: VocabEntry[]): string | null {
  const code = localStorage.getItem(`${PLACE_KEY}-${event}`);
  return places.some((p) => p.active && p.code === code) ? code : null;
}
export const rememberPlace = (event: SampleEventKind, place: string | null) => place && localStorage.setItem(`${PLACE_KEY}-${event}`, place);

/**
 * Samples for a screen. `key` says what is shown: rows of another key are never returned,
 * so a year never shows under the title of another one. `load` must be stable.
 */
export function useSamples(key: string, load: () => Promise<SampleRow[]>) {
  const { version } = useBank();
  // A new version makes a new function, which loads again and keeps the rows meanwhile.
  const loadKeyed = useCallback(async () => ({ key, version, rows: await load() }), [key, version, load]);
  const { data, error } = useLoad(loadKeyed, BANK_RULES);
  return { rows: data?.key === key ? data.rows : null, error };
}

/** Undoes something, says so, and brings the screen up to date. */
function useUndo() {
  const { changed } = useBank();
  const toast = useToast();
  return useCallback(
    (undo: Undo) => async () => {
      try {
        await takeBack(undo);
        toast({ text: 'Undone' });
      } catch (e) {
        toast({ kind: 'error', text: bankError(e) });
      }
      changed();
    },
    [changed, toast],
  );
}

/**
 * Everything the screens do to samples that exist. Each says what happened, with a way to
 * undo it, and returns whether it worked. Saves wait for the one before, so quick clicks
 * never overtake each other.
 */
export function useActions() {
  const { changed, me, placeName, usualPlace } = useBank();
  const toast = useToast();
  const undoing = useUndo();
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  // The newest version of each sample saved here, for the next save.
  const fresh = useRef(new Map<string, Sample>());

  const run = useCallback(
    (save: () => Promise<void>): Promise<boolean> => {
      const result = queue.current.then(async () => {
        try {
          await save();
          return true;
        } catch (e) {
          fresh.current.clear();
          toast({ kind: 'error', text: bankError(e) });
          return false;
        } finally {
          changed();
        }
      });
      queue.current = result;
      return result;
    },
    [changed, toast],
  );

  return useMemo(() => {
    const newest = (row: Sample): Sample => {
      const saved = fresh.current.get(row.id);
      return saved && Date.parse(saved.updated_at) > Date.parse(row.updated_at) ? saved : row;
    };

    /** Dates, comment or what the code is made of. */
    const edit = (row: SampleRow, change: SampleChange, done?: string) =>
      run(async () => {
        const before = newest(row);
        const saved = await updateSample(before, change);
        fresh.current.set(row.id, saved);
        if (!done) return;
        const old = Object.fromEntries(Object.keys(change).map((k) => [k, before[k as keyof SampleChange] ?? null]));
        toast({ text: `${done} ${saved.sample_code}`, undo: () => void undoing({ samples: [{ id: row.id, ...old }] })() });
      });

    /**
     * Y instead of N or the other way round; null for no answer, as before. With `quick`, an
     * arrival that was replaced by mistake comes back with its own day and freezer.
     */
    const answer = (row: SampleRow, draft: EventDraft | null, quick = false) =>
      run(async () => {
        const { removed, added, again } = await changeAnswer(row, draft, quick);
        if (draft && !again) rememberPlace(draft.event, draft.place);
        const where = again ? ', as before' : draft?.place ? `, ${placeName(draft.place)}` : '';
        toast({
          text: draft ? `${SAMPLE_EVENT_LABELS[draft.event]}: ${row.sample_code}${where}` : `${SAMPLE_EVENT_LABELS[row.status as Answer]} taken back: ${row.sample_code}`,
          undo: () => void undoing({ events: added ? [added] : [], restored: removed ? [removed] : [] })(),
        });
      });

    /** The same thing for one or many samples. */
    const record = (rows: SampleRow[], draft: EventDraft) => {
      const [only] = rows;
      if (rows.length === 1 && isAnswer(only!.status) && isAnswer(draft.event)) return answer(only!, draft);
      return run(async () => {
        const events = await addEvents(rows.map((r) => r.id), draft);
        rememberPlace(draft.event, draft.place);
        const what = rows.length === 1 ? rows[0]!.sample_code : plural(rows.length, 'sample');
        const where = draft.place ? `, ${placeName(draft.place)}` : '';
        const text = `${SAMPLE_EVENT_LABELS[draft.event]}: ${what}${where}`;
        // Undo only if it can take back every one of them.
        toast({ text, undo: events.length === rows.length ? () => void undoing({ events })() : undefined });
      });
    };

    const today_ = (event: SampleEventKind, place: string | null): EventDraft => ({
      event, happened_on: today(), person_id: me, place, reason: null, detail: null,
    });

    return {
      edit,
      record,
      /** Neither Y nor N, for a click by mistake. */
      clearAnswer: (row: SampleRow) => answer(row, null),
      /** The Y of the table: it arrived today, unless corrected. */
      receive: (row: SampleRow) => {
        const draft = today_('received', usualPlace('received'));
        return row.status === 'not_received' ? answer(row, draft, true) : record([row], draft);
      },
      /** The day it arrived, corrected. */
      setReceived: (row: SampleRow, day: string | null) =>
        run(async () => {
          const event = (await fetchEvents(row.id)).find((e) => e.id === row.received_event_id);
          if (event) await updateEvent(event, { happened_on: day });
          toast({ text: day ? `Received on ${shortDay(day)}` : 'Day of arrival cleared' });
        }),
      /**
       * Another freezer. Filling it in, or correcting what one just entered, changes the
       * record; otherwise the sample was moved, which is something that happened.
       */
      setPlace: (row: SampleRow, place: string) =>
        run(async () => {
          const events = (await fetchEvents(row.id)).filter((e) => !e.removed);
          const last = events.findLast((e) => ['received', 'moved', 'archived'].includes(e.event));
          const mine = last && last.created_by === me && Date.now() - Date.parse(last.created_at) < 3_600_000;
          if (last && (!last.place || mine)) {
            await updateEvent(last, { place });
            rememberPlace(last.event, place);
            toast({ text: placeName(place) });
            return;
          }
          const added = await addEvents([row.id], today_('moved', place));
          toast({ text: `Moved to ${placeName(place)}`, undo: () => void undoing({ events: added })() });
        }),
      undoing,
    };
  }, [run, toast, undoing, me, placeName, usualPlace]);
}
export type Actions = ReturnType<typeof useActions>;

/** Who can be chosen as the person who did something. */
export const staffOf = (people: Person[]) => people.filter((p) => p.active && ['lab_member', 'student', 'visitor'].includes(p.kind));
