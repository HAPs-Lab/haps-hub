/** Row shapes of the Extraction Tracker (see docs/data-dictionary.md), and its steps in words. */
import type { StandardColumns } from './models';
import type { SampleKind } from './samples';
import { formatAmount } from './standards';

export type StepKind = 'check' | 'standard' | 'ase';

/** One step of a procedure, and of the batches that started with it. */
export interface Step {
  id: string;
  day: number;
  /** 0 is the whole sample, 1 the first of the parts. */
  part: number;
  kind: StepKind;
  /** The operator ticks it; otherwise it is only an instruction. */
  confirm: boolean;
  name: string;
  /** Instructions. */
  how?: string;
  /** Only for a standard. */
  volume_ul?: number;
  /** Only for a standard: vocabulary list standard_role. */
  role?: string;
  /** Only for a standard: not every sample gets it. */
  some?: boolean;
  /** Only for an ASE run. */
  method?: string;
  sequence?: string;
}

export interface Procedure extends StandardColumns {
  code: string;
  title: string;
  sampler: string;
  /** Names of the parts a sample is divided into; empty when it stays whole. */
  parts: string[];
  steps: Step[];
  active: boolean;
  needs_review: boolean;
}

export interface ExtractionBatch extends StandardColumns {
  project_id: string;
  sampler: string;
  year: number;
  started_on: string;
  /** Empty while the batch is open. */
  finished_on: string | null;
  letter: string | null;
  /** Built by the database (GAPS_SIP_2022_20231205-20231208). */
  batch_code: string;
  procedure_id: string;
  /** Copied from the procedure when the batch started. */
  parts: string[];
  steps: Step[];
  notes: string | null;
  needs_review: boolean;
}

/** A sample or lab blank of a batch (the view batch_samples). */
export interface BatchSample {
  id: string;
  batch_id: string;
  /** Number on cells and tubes. */
  position: number;
  sample_id: string;
  sample_code: string;
  kind: SampleKind;
  project_id: string;
  year: number;
  sampler: string;
  quarter: number | null;
  replicate: string | null;
  extraction_date: string | null;
  short_code: string | null;
  site_name: string | null;
}

export type EntryResult = 'done' | 'not_done' | 'problem' | 'not_used';

/** What one box of the batch sheet says; everything empty when it was taken back. */
export interface EntryValues {
  result: EntryResult | null;
  volume_ul: number | null;
  standard_id: string | null;
  vial: number | null;
  method: string | null;
  comment: string | null;
  done_on: string | null;
  person_id: string | null;
}

export interface BatchEntry extends StandardColumns, EntryValues {
  batch_id: string;
  /** Empty for a step that was not used at all. */
  item_id: string | null;
  step_id: string;
  /** Another value entered for this box without a connection, which was not kept. */
  not_kept: Partial<EntryValues> | null;
  needs_review: boolean;
}

export const ENTRY_RESULT_LABELS: Record<EntryResult, string> = {
  done: 'Done',
  not_done: 'Not done',
  problem: 'Problem',
  not_used: 'Not used',
};

const STEP = 'step:';

/** "Recovery mix, day 1, 100 µL, surrogate" */
export function stepText(step: Step, parts: string[] = []): string {
  return [
    step.name,
    `day ${step.day}`,
    step.part > 0 && (parts[step.part - 1] ?? `part ${step.part}`),
    step.kind === 'standard' && step.volume_ul && `${formatAmount(step.volume_ul)} µL`,
    step.kind === 'standard' && step.role,
    step.some && 'only some samples',
    step.kind === 'ase' && step.method && `method ${step.method}`,
    step.kind === 'ase' && step.sequence && `sequence ${step.sequence}`,
    !step.confirm && 'instruction only',
    step.how,
  ]
    .filter(Boolean)
    .join(', ');
}

/** True for the lines that steps are split into for the history. */
export const isStepPart = (column: string) => column.startsWith(STEP);

/** Values of a procedure, batch or entry with nothing left that only a computer can read. */
export function readableExtraction(values: Record<string, unknown>): Record<string, unknown> {
  const out = { ...values };
  const parts = (out.parts as string[] | null) ?? [];
  if (Array.isArray(out.steps)) {
    for (const step of out.steps as Step[]) out[STEP + step.id] = stepText(step, parts);
    delete out.steps;
  }
  if (Array.isArray(out.parts)) out.parts = parts.join(', ') || null;
  if (out.not_kept) {
    const other = out.not_kept as Partial<EntryValues>;
    out.not_kept = [
      other.result && ENTRY_RESULT_LABELS[other.result],
      other.volume_ul && `${formatAmount(other.volume_ul)} µL`,
      other.method && `method ${other.method}`,
      other.comment,
    ].filter(Boolean).join(', ') || 'empty';
  }
  return out;
}

/** Names of the steps in order when only their order differs; null otherwise. */
export function movedSteps(old: unknown, now: unknown): { before: string; after: string } | null {
  if (!Array.isArray(old) || !Array.isArray(now)) return null;
  const names = (steps: Step[]) => steps.map((s) => s.name).join(', ');
  const [before, after] = [names(old as Step[]), names(now as Step[])];
  const sameSteps = old.length === now.length && (old as Step[]).every((s) => (now as Step[]).some((n) => n.id === s.id));
  return sameSteps && before !== after && (old as Step[]).some((s, i) => (now as Step[])[i]!.id !== s.id) ? { before, after } : null;
}
