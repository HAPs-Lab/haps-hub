import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { type CalendarEntry, type CalendarNote } from 'core/data';
import { useLoad } from 'core/ui';
import { createEntry, createNote, fetchCalendar, updateEntry, updateNote } from './data';
import { CALENDAR_RULES, calendarError, defaultStatus, type EntryChange, type EntryPlace } from './logic';

interface Records {
  entries: CalendarEntry[];
  notes: CalendarNote[];
}
const NONE: Records = { entries: [], notes: [] };

/** The loaded records with the ones saved since; the newer version of each wins. */
function merge<T extends { id: string; updated_at: string }>(loaded: T[], saved: T[]): T[] {
  const all = new Map(loaded.map((r) => [r.id, r]));
  for (const r of saved) {
    const other = all.get(r.id);
    if (!other || Date.parse(r.updated_at) >= Date.parse(other.updated_at)) all.set(r.id, r);
  }
  return [...all.values()];
}

/**
 * The whole calendar, and saving to it. Every save is one small change, sent at once.
 * Saves wait for the one before, so quick clicks never overtake each other. They return
 * what went wrong, or null.
 */
export function useCalendar() {
  const { data, error, reload } = useLoad(fetchCalendar, CALENDAR_RULES);
  const [saved, setSaved] = useState<Records>(NONE);
  const order = useMemo(() => data?.samplers.map((s) => s.code) ?? [], [data]);
  const records = useMemo<Records>(
    () => ({
      entries: merge(data?.entries ?? [], saved.entries).sort(
        (a, b) => a.quarter - b.quarter || order.indexOf(a.sampler) - order.indexOf(b.sampler),
      ),
      notes: merge(data?.notes ?? [], saved.notes),
    }),
    [data, saved, order],
  );
  const latest = useRef<Records>(NONE);
  useEffect(() => {
    latest.current = records;
  }, [records]);
  const queue = useRef<Promise<unknown>>(Promise.resolve());

  const run = useCallback(
    (save: () => Promise<Partial<Records>>): Promise<string | null> => {
      const result = queue.current.then(async () => {
        try {
          const added = await save();
          latest.current = {
            entries: merge(latest.current.entries, added.entries ?? []),
            notes: merge(latest.current.notes, added.notes ?? []),
          };
          setSaved((s) => ({
            entries: merge(s.entries, added.entries ?? []),
            notes: merge(s.notes, added.notes ?? []),
          }));
          return null;
        } catch (e) {
          return calendarError(e);
        } finally {
          // Also brings in what others changed meanwhile.
          reload();
        }
      });
      queue.current = result;
      return result;
    },
    [reload],
  );

  const saveEntry = useCallback(
    (place: EntryPlace, change: EntryChange) =>
      run(async () => {
        const now = latest.current.entries.find(
          (e) =>
            e.project_id === place.project_id &&
            e.year === place.year &&
            e.quarter === place.quarter &&
            e.sampler === place.sampler,
        );
        return { entries: [now ? await updateEntry(now, change) : await createEntry({ ...fresh(place), ...change })] };
      }),
    [run],
  );

  /** Puts a sampler on the calendar, also one that was taken off before. */
  const addEntry = useCallback(
    (place: EntryPlace) => saveEntry(place, { ...fresh(place), removed: false }),
    [saveEntry],
  );

  const saveNote = useCallback(
    (project_id: string, year: number, note: string | null) =>
      run(async () => {
        const now = latest.current.notes.find((n) => n.project_id === project_id && n.year === year);
        if (!now && !note) return {};
        return { notes: [now ? await updateNote(now, note) : await createNote({ project_id, year, note })] };
      }),
    [run],
  );

  /** After approving, denying or restoring: records can also disappear. */
  const refresh = useCallback(() => {
    setSaved(NONE);
    reload();
  }, [reload]);

  return { data: data && { ...data, ...records }, error, refresh, addEntry, saveEntry, saveNote };
}

function fresh(place: EntryPlace) {
  const { project_id, year, quarter, sampler } = place;
  return {
    project_id,
    year,
    quarter,
    sampler,
    last_quarter: quarter,
    archive: false,
    status: defaultStatus(year, quarter, new Date()),
  };
}
