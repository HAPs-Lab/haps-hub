import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { shortDay, today, type EntryValues, type ExtractionBatch, type Procedure, type Project, type VocabEntry } from 'core/data';
import { useToast } from 'core/ui';
import type { LabPerson, LabStandard, LastVial } from './data';
import type { Lab, LabState } from './lab';
import { Sheet, vialText } from './logic';
import { boxKey, EMPTY, overlay, valuesOf, type Box } from './queue';

/** Who did what is ticked now, and when. */
export interface Who {
  person_id: string;
  done_on: string;
}

export interface LabView {
  lab: Lab;
  state: LabState;
  /** The signed-in person. */
  me: string;
  mayEdit: boolean;
  mayReview: boolean;
  who: Who;
  setWho: (who: Partial<Who>) => void;
  projects: Project[];
  procedures: Procedure[];
  standards: LabStandard[];
  /** Lab members, for "who". */
  staff: LabPerson[];
  samplers: VocabEntry[];
  roles: VocabEntry[];
  person: (id: string | null) => LabPerson | undefined;
  network: (projectId: string) => string;
  procedure: (id: string) => Procedure | undefined;
  standard: (id: string | null) => LabStandard | undefined;
  /** Label of a vial: RP284c. */
  vialName: (id: string | null, vial: number | null) => string;
  roleName: (code: string | undefined) => string;
  /** The vial used last in a step with this name, if something is left of it. */
  lastVial: (stepName: string) => LastVial | undefined;
}

export const LabContext = createContext<LabView | null>(null);

export function useLab(): LabView {
  const view = useContext(LabContext);
  if (!view) throw new Error('useLab must be used inside the LabContext');
  return view;
}

/** Who and when goes with every tick, in short: the initials and "Today". */
export function useWhoText() {
  const { who, person } = useLab();
  const p = person(who.person_id);
  return { name: p?.full_name ?? '', initials: p?.initials ?? null, day: who.done_on === today() ? 'Today' : shortDay(who.done_on) };
}

/** Boxes of every batch, with what waits on top. */
export function useSheets(): (batch: ExtractionBatch) => Sheet {
  const { state } = useLab();
  const { rows, queue, items } = state;
  const boxes = useMemo(() => overlay(rows.values(), queue), [rows, queue]);
  return useCallback((batch: ExtractionBatch) => new Sheet(batch, items.get(batch.id) ?? [], boxes), [items, boxes]);
}

/** One batch, also when it is finished. `missing` once it is sure that it is not there. */
export function useSheet(id: string): { sheet: Sheet | null; missing: boolean } {
  const { lab, state } = useLab();
  const sheetOf = useSheets();
  const [asked, setAsked] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    lab.watch(id).catch(() => undefined).finally(() => alive && setAsked(id));
    return () => {
      alive = false;
      lab.unwatch(id);
    };
  }, [lab, id]);
  const batch = state.batches.get(id);
  return { sheet: useMemo(() => (batch ? sheetOf(batch) : null), [batch, sheetOf]), missing: asked === id && !batch };
}

/** Fills in boxes, says what was done and offers to undo it. */
export function useEnter() {
  const { lab } = useLab();
  const toast = useToast();
  return useCallback(
    (entries: { box: Box; values: EntryValues }[], text?: string) => {
      const { rows, queue } = lab.get();
      const before = entries.map(({ box }) => {
        const key = boxKey(box);
        return { box, values: queue.get(key)?.values ?? valuesOf(rows.get(key)) ?? EMPTY };
      });
      lab.enter(entries);
      if (text) toast({ text, undo: () => lab.enter(before) });
    },
    [lab, toast],
  );
}

export function vialNamer(standards: Map<string, LabStandard>) {
  return (id: string | null, vial: number | null) => vialText(id ? standards.get(id) : undefined, vial);
}
