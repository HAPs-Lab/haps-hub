/**
 * Pure helpers of the Sample Bank (no Supabase calls), covered by logic.test.ts: names,
 * order, likely mistakes, search, planning a year, and the size of the site cards.
 */
import {
  addDays,
  dayText,
  daysBetween,
  friendlyError,
  shortTime,
  type ErrorRules,
  type Sample,
  type SampleEventKind,
  type SampleKind,
  type SampleRow,
  type SampleStatus,
  type Site,
} from 'core/data';

// ---------- Names and order ----------

/** What decides the code of a sample of a site. */
export interface SamplePlace {
  site_id: string;
  kind: Exclude<SampleKind, 'lab_blank'>;
  year: number;
  quarter: number;
  sampler: string;
}

/** The code the database will build, to show before saving. */
export function sampleCode(place: SamplePlace, site: Pick<Site, 'site_code' | 'short_code'>, replicate: string | null): string {
  const network = site.site_code.slice(0, -site.short_code.length - 1);
  return [network, place.kind === 'field_blank' && 'FB', site.short_code, `Q${place.quarter}`, place.year, place.sampler, replicate]
    .filter(Boolean)
    .join('_');
}

type Named = Pick<Sample, 'kind' | 'quarter' | 'replicate'>;

/** "Q2", "FB" or "LB": all there is room for in a circle. */
export function shortName(s: Named): string {
  return s.kind === 'sample' ? `Q${s.quarter}` : s.kind === 'field_blank' ? 'FB' : 'LB';
}

/** "Q2 B", "Field blank Q2" */
export function longName(s: Named): string {
  const name = s.kind === 'sample' ? `Q${s.quarter}` : s.kind === 'field_blank' ? `Field blank Q${s.quarter}` : 'Lab blank';
  return s.replicate ? `${name} ${s.replicate}` : name;
}

export const KIND_LABELS: Record<SampleKind, string> = { sample: 'Sample', field_blank: 'Field blank', lab_blank: 'Lab blank' };

const KIND_ORDER: SampleKind[] = ['field_blank', 'sample', 'lab_blank'];

/** Sampler, blanks first, quarter, letter. `samplers` are the codes in the order of the list. */
export function bySample(samplers: string[]) {
  return (a: Sample, b: Sample) =>
    samplers.indexOf(a.sampler) - samplers.indexOf(b.sampler) ||
    KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind) ||
    (a.quarter ?? 0) - (b.quarter ?? 0) ||
    (a.replicate ?? '').localeCompare(b.replicate ?? '');
}

/** Enough of a sample, saved or not, to tell which letters are taken. */
export type Lettered = Pick<Sample, 'site_id' | 'kind' | 'year' | 'quarter' | 'sampler' | 'replicate'>;

const samePlace = (a: Lettered, b: Omit<Lettered, 'replicate'>) =>
  a.site_id === b.site_id && a.kind === b.kind && a.year === b.year && a.quarter === b.quarter && a.sampler === b.sampler;

/** The samples that differ only in their letter, this one included. */
export function twins<T extends Sample>(rows: T[], sample: Sample): T[] {
  if (sample.kind === 'lab_blank') return rows.filter((r) => r.id === sample.id);
  return rows.filter((r) => samePlace(r, sample)).sort((a, b) => (a.replicate ?? '').localeCompare(b.replicate ?? ''));
}

const LETTERS = Array.from({ length: 26 }, (_, i) => String.fromCharCode(65 + i));

/**
 * The letter a new sample gets: none for the first one, then B, C... The first one keeps
 * its code without a letter, which counts as A. Undefined when all are taken.
 */
export function nextLetter(rows: Lettered[], place: SamplePlace): string | null | undefined {
  const used = lettersAt(rows, place);
  return used.size === 0 ? null : LETTERS.find((l) => !used.has(l));
}

const lettersAt = (rows: Lettered[], place: SamplePlace) => new Set(rows.filter((r) => samePlace(r, place)).map((r) => r.replicate ?? 'A'));

/** The letter after correcting where a sample belongs: its own (or none) if there is company and it is free. */
export function letterAfter(others: Lettered[], place: SamplePlace, own: string | null): string | null | undefined {
  const used = lettersAt(others, place);
  return used.size > 0 && !used.has(own ?? 'A') ? own : nextLetter(others, place);
}

/** True for a sample without a letter that has got company. */
export function needsLetter(rows: Sample[], sample: Sample): boolean {
  return sample.kind !== 'lab_blank' && !sample.replicate && rows.some((r) => r.id !== sample.id && samePlace(r, sample));
}

// ---------- Status ----------

/** It arrived, whatever happened to it afterwards. */
export const isHere = (status: SampleStatus) => ['received', 'extracted', 'shipped', 'archived'].includes(status);
/** It may still come. */
export const isExpected = (status: SampleStatus) => status === 'planned' || status === 'sent';

const IN_LAB: SampleEventKind[] = ['extracted', 'portion_taken', 'moved', 'shipped', 'archived'];
const POSSIBLE: Record<SampleStatus, SampleEventKind[]> = {
  planned: ['sent', 'received', 'not_received'],
  sent: ['received', 'not_received'],
  not_received: ['received'],
  received: IN_LAB,
  archived: IN_LAB,
  extracted: IN_LAB,
  // A partner may send it back.
  shipped: ['received', ...IN_LAB],
};

/**
 * What can happen next to samples with these statuses, in a fixed order. A single sample in
 * the lab can also be corrected to "not received"; for many that would be a mistake.
 */
export function possibleEvents(statuses: SampleStatus[]): SampleEventKind[] {
  const order: SampleEventKind[] = ['sent', 'received', ...IN_LAB, 'not_received'];
  const corrected = statuses.length === 1 && statuses[0] === 'received';
  return order.filter((e) => statuses.some((s) => POSSIBLE[s].includes(e)) || (corrected && e === 'not_received'));
}
export const canHappen = (event: SampleEventKind, status: SampleStatus) => POSSIBLE[status].includes(event);

// ---------- Dates ----------

type Dated = Pick<Sample, 'kind' | 'year' | 'quarter' | 'deployed_on' | 'retrieved_on'>;

export function samplingDays(s: Pick<Sample, 'deployed_on' | 'retrieved_on'>): number | null {
  return s.deployed_on && s.retrieved_on ? daysBetween(s.deployed_on, s.retrieved_on) : null;
}

const quarterOf = (day: string) => Math.ceil(Number(day.slice(5, 7)) / 3);

/** A likely mistake in the dates, in words. It never stops anyone from saving. */
export function doubt(s: Dated): string | null {
  const days = samplingDays(s);
  if (days !== null && days < 0) return 'Retrieved before it was deployed';
  if (days !== null && days > 200) return `${days} days: check the year`;
  const far = [s.deployed_on, s.retrieved_on].some((d) => d && Math.abs(Number(d.slice(0, 4)) - s.year) > 1);
  if (far) return 'Check the year';
  if (s.kind === 'sample' && days !== null && days > 20) {
    // Most of the time counts: samples are often changed a few days before or after a quarter ends.
    const middle = quarterOf(addDays(s.deployed_on!, Math.round(days / 2)));
    if (middle !== s.quarter) return `These dates are in Q${middle}, not Q${s.quarter}`;
  }
  return null;
}

/** Something that should be known by now is not. */
export function isIncomplete(s: SampleRow): boolean {
  return s.kind !== 'lab_blank' && isHere(s.status) && (!s.deployed_on || !s.retrieved_on || (s.status === 'received' && !s.place));
}

/** First day of a quarter: where the calendar opens while there is no date. */
export const quarterStart = (year: number, quarter: number) => `${year}-${String(quarter * 3 - 2).padStart(2, '0')}-01`;

// ---------- Search ----------

function plain(text: string): string {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

export const wordsOf = (query: string) => plain(query).split(/\s+/).filter(Boolean);

/** What to search in, prepared once: it is compared with every key that is pressed. */
export const searchable = (texts: (string | null | undefined)[]) => plain(texts.filter(Boolean).join(' '));

/** Every word appears somewhere in the text, which comes from searchable(). */
export function hasWords(query: string, text: string): boolean {
  return wordsOf(query).every((w) => text.includes(w));
}

/** Like hasWords; a single letter means the replicate, so "AF05 Q2 B" finds one sample. */
export function sampleMatches(query: string, sample: Pick<Sample, 'replicate'>, text: string): boolean {
  return wordsOf(query).every((w) => (/^[a-z]$/.test(w) ? sample.replicate?.toLowerCase() === w : text.includes(w)));
}

/**
 * The sample a person means by what they typed, if it is clear: exactly one is left.
 * Field blanks count only if the words say so; otherwise "AF05 Q2" would never be clear.
 */
export function meantSample<T extends Sample>(query: string, found: T[]): T | null {
  if (!query.trim()) return null;
  const blanks = /\b(fb|lb|blank|field|lab)\b/.test(plain(query).replaceAll('_', ' '));
  const likely = blanks ? found : found.filter((s) => s.kind === 'sample');
  return likely.length === 1 ? likely[0]! : found.length === 1 ? found[0]! : null;
}

// ---------- Planning a year ----------

export type BlankPlan = 'first' | 'each' | 'none';
export interface YearPlan {
  project_id: string;
  year: number;
  sampler: string;
  quarters: number[];
  blanks: BlankPlan;
  /** Ids of the sites, in order. */
  sites: string[];
  /** Sites with more than one sample per quarter, or another number of field blanks. */
  more: Record<string, { samples: number; blanks: number }>;
}
export type NewSample = SamplePlace & { project_id: string; replicate: string | null };

const letters = (n: number): (string | null)[] => (n > 1 ? LETTERS.slice(0, n) : Array<null>(n).fill(null));

/** Every sample of the plan, whether it exists or not. */
export function planSamples(plan: YearPlan): NewSample[] {
  const quarters = [...plan.quarters].sort();
  const blankQuarters = plan.blanks === 'none' ? [] : plan.blanks === 'each' ? quarters : quarters.slice(0, 1);
  return plan.sites.flatMap((site_id) => {
    const n = plan.more[site_id] ?? { samples: 1, blanks: 1 };
    const make = (kind: SamplePlace['kind'], quarter: number, count: number) =>
      letters(count).map((replicate) => ({ project_id: plan.project_id, site_id, kind, year: plan.year, quarter, sampler: plan.sampler, replicate }));
    return [...blankQuarters.flatMap((q) => make('field_blank', q, n.blanks)), ...quarters.flatMap((q) => make('sample', q, n.samples))];
  });
}

/** Leaves out what exists. No letter and the letter A are the same place. */
export function onlyNew(planned: NewSample[], existing: Sample[]): NewSample[] {
  const key = (s: NewSample | Sample) => [s.site_id, s.kind, s.year, s.quarter, s.sampler, s.replicate ?? 'A'].join('|');
  const taken = new Set(existing.map(key));
  return planned.filter((s) => !taken.has(key(s)));
}

/** Which sites a year had, and where there was more than one of something. */
export function patternOf(rows: Sample[]): Pick<YearPlan, 'more'> & { sites: Set<string> } {
  const counts = new Map<string, Record<'sample' | 'field_blank', Map<string, number>>>();
  for (const s of rows) {
    if (!s.site_id || s.kind === 'lab_blank') continue;
    const site = counts.get(s.site_id) ?? { sample: new Map<string, number>(), field_blank: new Map<string, number>() };
    const place = `${s.sampler}|${s.quarter}`;
    site[s.kind].set(place, (site[s.kind].get(place) ?? 0) + 1);
    counts.set(s.site_id, site);
  }
  const more: YearPlan['more'] = {};
  for (const [id, site] of counts) {
    const [samples, blanks] = [Math.max(0, ...site.sample.values()), Math.max(0, ...site.field_blank.values())];
    if (samples > 1 || blanks > 1) more[id] = { samples: Math.max(1, samples), blanks };
  }
  return { sites: new Set(counts.keys()), more };
}

// ---------- Site cards ----------

export interface SamplerColumns {
  sampler: string;
  /** "FB", "Q1"...: the same places for every site, so that all cards have one size. */
  places: string[];
}

export function cardColumns(rows: Sample[], samplers: string[]): SamplerColumns[] {
  return samplers.flatMap((sampler) => {
    const own = rows.filter((r) => r.sampler === sampler && r.kind !== 'lab_blank');
    if (!own.length) return [];
    const quarters = [1, 2, 3, 4].filter((q) => own.some((r) => r.kind === 'sample' && r.quarter === q));
    return [{ sampler, places: [...(own.some((r) => r.kind === 'field_blank') ? ['FB'] : []), ...quarters.map((q) => `Q${q}`)] }];
  });
}

const PAGE_REM = 62;
const PHONE_REM = 21.4;

/**
 * How wide a card is, and whether the name goes above the samples or beside them: whatever
 * puts more cards in a row. Decided once for the whole list.
 */
export function cardLayout(columns: SamplerColumns[]): { width: number; above: boolean; aboveOnPhone: boolean } {
  const width = (circle: number, gap: number, edge: number, name: number) =>
    name + columns.reduce((sum, c) => sum + c.places.length * circle + (c.places.length - 1) * gap + edge, 0) + (columns.length - 1) * 0.5 + 1.5;
  const inRow = (w: number) => Math.floor((PAGE_REM + 0.5) / (w + 0.5));
  const beside = width(2.25, 0.4, 0.9, 6.4);
  const under = Math.max(16, width(2.25, 0.4, 0.9, 0));
  const above = inRow(under) > inRow(beside);
  return { width: above ? under : beside, above, aboveOnPhone: width(2.1, 0.3, 0.7, 4.6) > PHONE_REM };
}

// ---------- Files and errors ----------

type Cell = string | number | null;

export function toSheet(rows: SampleRow[], site: (id: string | null) => Site | undefined, status: (s: SampleStatus) => string, reason: (code: string | null) => string): Cell[][] {
  const head = ['Code', 'Site', 'Site name', 'Country', 'Kind', 'Year', 'Quarter', 'Letter', 'Sampler', 'Deployed', 'Time', 'Retrieved', 'Time', 'Sampling days', 'Returned', 'Received', 'Freezer', 'Status', 'Status since', 'More about the status', 'Comment'];
  return [
    head,
    ...rows.map((r) => {
      const s = site(r.site_id);
      return [
        r.sample_code, s?.site_code ?? null, s?.name ?? null, s?.country ?? null, KIND_LABELS[r.kind], r.year, r.quarter, r.replicate, r.sampler,
        r.deployed_on, shortTime(r.deployed_time), r.retrieved_on, shortTime(r.retrieved_time), samplingDays(r),
        isHere(r.status) ? 'Y' : r.status === 'not_received' ? 'N' : null,
        r.received_on, r.place, status(r.status), r.status_on, [reason(r.status_reason), r.status_detail].filter(Boolean).join(': ') || null, r.notes,
      ];
    }),
  ];
}

/** "6.5326° N, 1.4301° W" */
export function formatPosition(latitude: number, longitude: number): string {
  const part = (v: number, plus: string, minus: string) => `${Math.abs(v).toFixed(4)}° ${v < 0 ? minus : plus}`;
  return `${part(latitude, 'N', 'S')}, ${part(longitude, 'E', 'W')}`;
}

/** A copy of a record without one of its keys. */
export function without<T>(record: Record<string, T>, key: string): Record<string, T> {
  return Object.fromEntries(Object.entries(record).filter(([k]) => k !== key));
}

export const plural = (n: number, word: string) => `${n.toLocaleString('en')} ${word}${n === 1 ? '' : 's'}`;

/** "Apr 2, 2026", or that nobody knows. */
export const dayOrUnknown = (day: string | null) => (day ? dayText(day) : 'day not known');

export const BANK_RULES: ErrorRules = {
  HH410: () => 'Someone else changed one of these samples meanwhile. The list is up to date now: check it and save again.',
  '23505': () => 'A sample with this code exists already. Reload the page to see it.',
  '23503': (where) => (where.includes('sample') ? 'Other records use this sample, so it cannot be deleted.' : undefined),
};
export const bankError = (e: unknown) => friendlyError(e, BANK_RULES);
