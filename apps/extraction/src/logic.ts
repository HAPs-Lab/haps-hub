/** Names, progress, steps and files of the Extraction Tracker. No screens or database calls. */
import { formatAmount, vialCode, type BatchSample, type EntryValues, type ExtractionBatch, type Standard, type Step } from 'core/data';
import type { ErrorRules } from 'core/data';
import { boxKey, EMPTY, type Shown } from './queue';

export const RULES: ErrorRules = {
  HH410: (text) => text.trim(),
  '23505': (text) => (/procedures_code/.test(text) ? 'There is a procedure with this code already.' : undefined),
  '23503': (text) => (/procedures|extraction_batches_procedure/.test(text) ? 'Batches were made with this procedure, so it cannot be deleted. Take it out of use instead.' : undefined),
  // Raised by the database in plain words.
  '23514': (text) => (/violates|constraint/.test(text) ? undefined : text.trim()),
};

export const plural = (n: number, word: string, many = `${word}s`) => `${n} ${n === 1 ? word : many}`;

type Named = Pick<BatchSample, 'kind' | 'short_code' | 'quarter' | 'replicate' | 'extraction_date' | 'sample_code'>;

/** On a tile: AF05 over "Q2", or LB_A over "lab blank". */
export function tileName(s: Named): [string, string] {
  if (s.kind === 'lab_blank') return [`LB_${s.replicate ?? 'A'}`, 'lab blank'];
  const letter = s.replicate ? ` ${s.replicate}` : '';
  return [s.short_code ?? '', `${s.kind === 'field_blank' ? 'FB ' : ''}Q${s.quarter}${letter}`];
}

/** In a sentence: "AF05 FB Q2", or LB_20261227_A. */
export function shortName(s: Named): string {
  if (s.kind === 'lab_blank') return blankName(s.extraction_date ?? '', s.replicate ?? 'A');
  return tileName(s).join(' ');
}

export const blankName = (day: string, letter: string) => `LB_${day.replaceAll('-', '')}_${letter}`;

/** "5 samples, 1 field blank, 2 lab blanks" */
export function countText(samples: Pick<BatchSample, 'kind'>[], moreBlanks = 0): string {
  const n = (kind: BatchSample['kind']) => samples.filter((s) => s.kind === kind).length;
  return (
    [
      [n('sample'), 'sample'],
      [n('field_blank'), 'field blank'],
      [n('lab_blank') + moreBlanks, 'lab blank'],
    ] as [number, string][]
  )
    .filter(([count]) => count > 0)
    .map(([count, word]) => plural(count, word))
    .join(', ');
}

/** "GAPS 2026": what the samples of a batch are. */
export const batchTitle = (b: Pick<ExtractionBatch, 'year'>, network: string) => `${network} ${b.year}`;

export const vialText = (standard: Pick<Standard, 'code' | 'vials'> | undefined, vial: number | null) => (standard ? vialCode(standard, vial) : '');

// ---------- A batch and its boxes ----------

/** What the screens of a batch need to know about its boxes. */
export class Sheet {
  constructor(
    readonly batch: ExtractionBatch,
    readonly items: BatchSample[],
    readonly boxes: ReadonlyMap<string, Shown>,
  ) {}

  at(step: Step, item: BatchSample): Shown | undefined {
    return this.boxes.get(boxKey({ batch_id: this.batch.id, item_id: item.id, step_id: step.id }));
  }
  /** The whole step was not used. */
  off(step: Step): Shown | undefined {
    return this.boxes.get(boxKey({ batch_id: this.batch.id, item_id: null, step_id: step.id }));
  }
  filled(step: Step): Shown[] {
    return this.items.flatMap((i) => this.at(step, i) ?? []);
  }
  /** Nothing left to do. Steps for some samples only are never counted as missing. */
  ready(step: Step): boolean {
    return !step.confirm || !!step.some || !!this.off(step) || this.items.every((i) => this.at(step, i));
  }
  get days(): number[] {
    return [...new Set(this.batch.steps.map((s) => s.day))].sort((a, b) => a - b);
  }
  /** The steps the operator confirms, in order. */
  get toConfirm(): Step[] {
    return byDay(this.batch.steps).filter((s) => s.confirm);
  }
  get next(): Step | undefined {
    return this.toConfirm.find((s) => !this.ready(s));
  }
  /** Volume, vial and method for the next box of a step: what most of its boxes have. */
  usual(step: Step): StepSettings {
    const values = this.filled(step).map((s) => s.values).filter((v) => v.result === 'done');
    const vial = most(values.filter((v) => v.standard_id).map((v) => `${v.standard_id}|${v.vial ?? ''}`));
    const [standard_id, n] = vial?.split('|') ?? [];
    return {
      volume_ul: most(values.flatMap((v) => v.volume_ul ?? [])) ?? step.volume_ul ?? null,
      standard_id: standard_id ?? null,
      vial: n ? Number(n) : null,
      method: most(values.flatMap((v) => v.method ?? [])) ?? step.method ?? null,
    };
  }
}

export type StepSettings = Pick<EntryValues, 'volume_ul' | 'standard_id' | 'vial' | 'method'>;

/** The value that is there most often; the first of them when several are. */
export function most<T>(list: T[]): T | undefined {
  const count = new Map<T, number>();
  for (const x of list) count.set(x, (count.get(x) ?? 0) + 1);
  return [...count].reduce<[T, number] | undefined>((best, x) => (!best || x[1] > best[1] ? x : best), undefined)?.[0];
}

export const byDay = (steps: Step[]) => [...steps].sort((a, b) => a.day - b.day);

/** A tick for this step, with what goes in it. */
export function tick(step: Step, settings: StepSettings, who: { person_id: string; done_on: string }): EntryValues {
  return {
    ...EMPTY,
    ...who,
    result: 'done',
    ...(step.kind === 'standard' ? { volume_ul: settings.volume_ul, standard_id: settings.standard_id, vial: settings.vial } : {}),
    ...(step.kind === 'ase' ? { method: settings.method } : {}),
  };
}

/** What is different about a box, compared with the rest of its step. */
export function differences(step: Step, values: EntryValues, usual: StepSettings, vialName: (id: string | null, vial: number | null) => string): string[] {
  const out: string[] = [];
  if (values.result !== 'done') return out;
  if (step.kind === 'standard') {
    if (values.volume_ul !== usual.volume_ul) out.push(values.volume_ul ? `${formatAmount(values.volume_ul)} µL` : 'no volume');
    if (values.standard_id !== usual.standard_id || values.vial !== usual.vial) out.push(vialName(values.standard_id, values.vial) || 'no vial');
  }
  if (step.kind === 'ase' && values.method !== usual.method) out.push(values.method ? `method ${values.method}` : 'no method');
  return out;
}

/** "12.5" or "12,5"; null when it is not a volume. */
export function parseVolume(text: string): number | null {
  const n = Number(text.trim().replace(',', '.'));
  return text.trim() && Number.isFinite(n) && n > 0 && n < 100_000 ? n : null;
}

// ---------- Steps ----------

export const newStepId = () => crypto.randomUUID().slice(0, 8);

/** Puts a step back in its place, or at the end of its day when it is new or on another day. */
export function placeStep(steps: Step[], step: Step): Step[] {
  const at = steps.findIndex((s) => s.id === step.id);
  if (at >= 0 && steps[at]!.day === step.day) return steps.with(at, step);
  const rest = byDay(steps.filter((s) => s.id !== step.id));
  const before = rest.filter((s) => s.day <= step.day).length;
  return rest.toSpliced(before, 0, step);
}

/** One place up (-1) or down (1). Past the end of a day it goes to the next one. */
export function moveStep(steps: Step[], id: string, by: -1 | 1): Step[] {
  const list = byDay(steps);
  const i = list.findIndex((s) => s.id === id);
  const [me, other] = [list[i], list[i + by]];
  if (!me || !other) return list;
  if (other.day !== me.day) return list.with(i, { ...me, day: other.day });
  return list.with(i, other).with(i + by, me);
}

/** Only what belongs to its kind, and nothing empty: how a step is stored. */
export function tidyStep(s: Step): Step {
  const text = (v: string | undefined) => v?.trim() || undefined;
  const base = { id: s.id, day: s.day, part: s.part, kind: s.kind, confirm: s.kind === 'standard' || s.confirm, name: s.name.trim(), how: text(s.how) };
  const own =
    s.kind === 'standard'
      ? { volume_ul: s.volume_ul, role: s.role, some: s.some || undefined }
      : s.kind === 'ase'
        ? { method: text(s.method), sequence: text(s.sequence) }
        : {};
  return Object.fromEntries(Object.entries({ ...base, ...own }).filter(([, v]) => v !== undefined)) as unknown as Step;
}

/** What is missing before a step can be saved. */
export function stepProblem(s: Step): string | null {
  if (!s.name.trim()) return 'Give the step a name.';
  if (s.kind === 'standard' && !(s.volume_ul && s.volume_ul > 0)) return 'Enter the volume.';
  if (s.kind === 'standard' && !s.role) return 'Choose what the standard is used as.';
  return null;
}

// ---------- Procedures from a file ----------

export interface FileProcedure {
  code: string;
  title: string;
  sampler: string;
  parts: string[];
  steps: Step[];
}

/**
 * Reads procedures from a JSON file: a list of { code, title, sampler, parts, steps }.
 * Steps get their ids here. Throws in plain words when something is not right.
 */
export function readProcedures(text: string, samplers: string[], roles: string[]): FileProcedure[] {
  let list: unknown;
  try {
    list = JSON.parse(text);
  } catch {
    throw new Error('This is not a file of procedures.');
  }
  if (!Array.isArray(list) || !list.length) throw new Error('This is not a file of procedures.');
  const codes = new Set<string>();
  return list.map((p: Partial<FileProcedure>, n) => {
    const name = p?.code || `Procedure ${n + 1}`;
    const fail = (why: string): never => {
      throw new Error(`${name}: ${why}`);
    };
    if (!p?.code?.trim() || !p.title?.trim()) fail('it needs a code and a name.');
    if (codes.has(p.code!.trim().toUpperCase())) fail('this code is in the file twice.');
    codes.add(p.code!.trim().toUpperCase());
    if (!samplers.includes(p.sampler ?? '')) fail(`there is no sampler "${p.sampler ?? ''}".`);
    const parts = (p.parts ?? []).map((x) => String(x).trim()).filter(Boolean);
    if (!Array.isArray(p.steps) || !p.steps.length) fail('it has no steps.');
    const steps = p.steps!.map((raw) => {
      const s = tidyStep({ ...raw, id: newStepId(), name: String(raw.name ?? ''), part: raw.part ?? 0, confirm: raw.confirm ?? false });
      const problem = stepProblem(s);
      if (problem) fail(`"${s.name || 'a step'}": ${problem}`);
      if (!['check', 'standard', 'ase'].includes(s.kind) || !Number.isInteger(s.day) || s.day < 1 || s.day > 99) fail(`"${s.name}" is not complete.`);
      if (!Number.isInteger(s.part) || s.part < 0 || s.part > parts.length) fail(`"${s.name}" is about a part that is not there.`);
      if (s.kind === 'standard' && !roles.includes(s.role!)) fail(`"${s.name}": there is no use "${s.role}".`);
      return s;
    });
    return { code: p.code!.trim(), title: p.title!.trim(), sampler: p.sampler!, parts, steps: byDay(steps) };
  });
}

/** Every word is somewhere in the text. */
export function matches(query: string, ...texts: (string | null | undefined)[]): boolean {
  const text = texts.join(' ').toLowerCase();
  return query.toLowerCase().split(/\s+/).every((w) => text.includes(w));
}
