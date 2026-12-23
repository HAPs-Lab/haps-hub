/** Checks the rows of a spreadsheet of the calendar before they are added. Covered by importing.test.ts. */
import type { CalendarEntry, CalendarNote, Project } from 'core/data';
import { cellNumber, cellText, type CheckedRow, type ImportField, type ImportRow } from 'core/import';
import { defaultStatus, entryText, QUARTERS, type EntryDraft } from './logic';

export const CALENDAR_FIELDS: ImportField[] = [
  { key: 'year', label: 'Year', titles: ['year', 'calendaryear'], required: true },
  { key: 'network', label: 'Network', titles: ['network', 'sites', 'project'], required: true },
  ...QUARTERS.map((q) => ({ key: `q${q}`, label: `Q${q}`, titles: [`q${q}`, `quarter${q}`], required: true })),
  { key: 'note', label: 'Comments', titles: ['comments', 'comment', 'notes', 'note'] },
];

/** What one network did in one year: saved together. */
export interface YearDraft {
  entries: EntryDraft[];
  note: Pick<CalendarNote, 'project_id' | 'year' | 'note'> | null;
}

export interface CalendarContext {
  projects: Project[];
  samplers: string[];
  statuses: string[];
  /** Everything in the Hub, also what was taken off the calendar. */
  entries: CalendarEntry[];
  notes: CalendarNote[];
  today: Date;
}

/** Short names of the networks in the lab's spreadsheets. */
const SHORT_NAMES: Record<string, string> = { core: 'GAPS', mc: 'GAPS-MC' };

type CellEntry = Omit<EntryDraft, 'project_id' | 'year' | 'status'> & { status?: string };

/**
 * What the text of one quarter says: "PUF archive SIP" is an archived PUF and a SIP.
 * Words after a sampler describe it. `unknown` holds the words that mean nothing here.
 */
export function readQuarter(text: string, quarter: number, samplers: string[], statuses: string[]) {
  const entries: CellEntry[] = [];
  const unknown: string[] = [];
  const has = (code: string) => samplers.find((s) => s.toLowerCase() === code);
  const words = text
    .toLowerCase()
    .replace(/whole year/g, 'integrated')
    .replace(/\bq([1-4]) to q([1-4])\b/g, 'to-q$2')
    .split(/[\s,;+/()]+/)
    .filter(Boolean);
  for (const word of words) {
    const last = entries.at(-1);
    const sampler = has(word);
    if (sampler) {
      entries.push({ quarter, last_quarter: quarter, sampler, archive: false });
    } else if (last && /^metals?$/.test(word) && last.sampler === 'PUF' && has('pufmetal')) {
      last.sampler = has('pufmetal')!;
    } else if (last && /^archived?$/.test(word)) {
      last.archive = true;
    } else if (last && word === 'integrated') {
      last.last_quarter = 4;
    } else if (last && /^to-q[1-4]$/.test(word)) {
      last.last_quarter = Number(word.at(-1));
    } else if (last && statuses.includes(word)) {
      last.status = word;
    } else {
      unknown.push(word);
    }
  }
  return { entries, unknown };
}

interface Block {
  line: number;
  year: string;
  network: string;
  quarters: string[];
  note: string;
}

/**
 * A network and year can take several rows: the name is on the first, and more samplers
 * or marks follow below. The year is only on the first network of that year.
 */
function toBlocks(rows: ImportRow[]): Block[] {
  const blocks: Block[] = [];
  let year = '';
  for (const { line, values } of rows) {
    const text = (key: string) => cellText(values[key]);
    if (text('year')) year = text('year');
    let block = blocks.at(-1);
    if (text('year') || text('network') || !block) {
      block = { line, year, network: text('network'), quarters: ['', '', '', ''], note: '' };
      blocks.push(block);
    }
    QUARTERS.forEach((q, i) => (block.quarters[i] = `${block.quarters[i]} ${text(`q${q}`)}`.trim()));
    block.note = `${block.note} ${text('note')}`.trim();
  }
  // Years without anything in them need no record.
  return blocks.filter((b) => b.note || b.quarters.some(Boolean));
}

export function checkCalendar(rows: ImportRow[], ctx: CalendarContext): CheckedRow<YearDraft>[] {
  const seen = new Map<string, number>();
  return toBlocks(rows).map((block) => checkBlock(block, ctx, seen));
}

function checkBlock(block: Block, ctx: CalendarContext, seen: Map<string, number>): CheckedRow<YearDraft> {
  const { line } = block;
  const problems: string[] = [];
  const notes: string[] = [];
  const code = SHORT_NAMES[block.network.toLowerCase()] ?? block.network;
  const project = ctx.projects.find((p) => p.code.toLowerCase() === code.toLowerCase());
  const year = cellNumber(block.year);
  const title = [project?.code ?? block.network, block.year].filter(Boolean).join(' ') || `Row ${line}`;

  if (!project) problems.push(block.network ? `There is no network "${block.network}" in the Hub.` : 'The network is empty.');
  if (year === null || !Number.isInteger(year) || year < 1950 || year > 2100) {
    problems.push(block.year ? `"${block.year}" is not a year.` : 'The year is empty.');
  }
  const found = QUARTERS.map((q, i) => readQuarter(block.quarters[i]!, q, ctx.samplers, ctx.statuses));
  found.forEach(({ entries, unknown }, i) => {
    if (unknown.length) problems.push(`Q${i + 1}: "${unknown.join(' ')}" is not understood.`);
    const twice = entries.find((e, at) => entries.findIndex((o) => o.sampler === e.sampler) !== at);
    if (twice) problems.push(`Q${i + 1}: ${twice.sampler} is there twice.`);
    const backwards = entries.find((e) => e.last_quarter < e.quarter);
    if (backwards) problems.push(`Q${i + 1}: ${backwards.sampler} ends before it starts.`);
  });
  if (project && problems.length === 0) {
    const key = `${project.id}|${year}`;
    if (seen.has(key)) problems.push(`${title} is also in row ${seen.get(key)}.`);
    else seen.set(key, line);
  }
  const details = (entries: Omit<EntryDraft, 'project_id' | 'year'>[]): [string, string][] => [
    ...QUARTERS.map((q): [string, string] => [
      `Q${q}`,
      entries.filter((e) => e.quarter === q).map((e) => entryText(e)).join('; '),
    ]),
    ['comment', block.note],
  ];
  if (!project || problems.length > 0) {
    return { line, title, problems, notes, details: QUARTERS.map((q, i) => [`Q${q}`, block.quarters[i]!]) };
  }

  const all = found.flatMap((f) =>
    f.entries.map((e): EntryDraft => ({
      ...e,
      project_id: project.id,
      year: year!,
      status: e.status ?? defaultStatus(year!, e.last_quarter, ctx.today),
    })),
  );
  const isHere = (d: EntryDraft) =>
    ctx.entries.some((e) => e.project_id === d.project_id && e.year === d.year && e.quarter === d.quarter && e.sampler === d.sampler);
  const entries = all.filter((d) => !isHere(d));
  const noteHere = ctx.notes.some((n) => n.project_id === project.id && n.year === year);
  const note = block.note && !noteHere ? { project_id: project.id, year: year!, note: block.note } : null;

  const exists = entries.length === 0 && !note;
  const skipped = all.filter(isHere).map((e) => `${e.sampler} in Q${e.quarter}`);
  if (block.note && noteHere) skipped.push('the comment');
  if (!exists && skipped.length) notes.push(`Already in the Hub, so skipped: ${skipped.join(', ')}.`);

  return {
    line,
    title,
    meta: QUARTERS.flatMap((q) => {
      const own = all.filter((e) => e.quarter === q);
      return own.length ? [`Q${q} ${own.map((e) => entryText(e, true)).join(' + ')}`] : [];
    }).join(' · '),
    record: { entries, note },
    exists,
    problems,
    notes,
    details: details(all),
  };
}
