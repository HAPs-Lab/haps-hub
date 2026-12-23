import { useMemo, useState, type DragEvent, type ReactNode } from 'react';
import { friendlyError, type ErrorRules } from '../data/errors';
import { Button, Chip, Disclosure, Empty, Notice, Segmented, useConfirm } from '../ui';
import { ChevronDown, FileSpreadsheet, Plus, TableProperties, Upload } from '../ui/icons';
import { matchColumns, readWorkbook, toRows, type ColumnMap, type ImportField, type ImportRow, type SheetData } from './sheet';

/** What the app makes of one spreadsheet row. */
export interface CheckedRow<T> {
  line: number;
  title: string;
  /** One short line about it. */
  meta?: string;
  /** What would be saved; missing if the row has problems. */
  record?: T;
  /** Already in the Hub: skipped, never changed. */
  exists?: boolean;
  /** Reasons it cannot be added. */
  problems: string[];
  /** Things worth a look; the row can still be added. */
  notes: string[];
  /** Everything that would be saved, in words. */
  details: [label: string, value: string][];
  /** Something to choose before adding, already set to the best guess. */
  choice?: { label: string; value: string; options: string[] };
}

type Kind = 'new' | 'check' | 'problem' | 'exists';

function kindOf(row: CheckedRow<unknown>): Exclude<Kind, 'check'> {
  if (row.problems.length > 0) return 'problem';
  return row.exists ? 'exists' : 'new';
}

const PAGE = 25;

/**
 * Brings the rows of an Excel file into the Hub: choose a file, look at a preview,
 * confirm. The same page for every app; the app says which columns it knows, checks the
 * rows and saves them. Show it to the admin only. The file never leaves this device.
 */
export function ImportPage<T>({
  title,
  things,
  fields,
  check,
  save,
  rules,
}: {
  title: string;
  /** What is imported, one and many: ['site', 'sites']. */
  things: [one: string, many: string];
  fields: ImportField[];
  /** Checks every row against the others and what is in the Hub. Choices are by line. Must be stable. */
  check: (rows: ImportRow[], choices: Record<number, string>) => CheckedRow<T>[];
  /** Saves all of them in one go, or none. */
  save: (records: T[]) => Promise<void>;
  rules?: ErrorRules;
}) {
  const [file, setFile] = useState<{ name: string; sheets: SheetData[] } | null>(null);
  const [sheetAt, setSheetAt] = useState(0);
  const [columns, setColumns] = useState<ColumnMap>({});
  const [choices, setChoices] = useState<Record<number, string>>({});
  const [show, setShow] = useState<Kind | 'all'>('all');
  const [limit, setLimit] = useState(PAGE);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [confirmDialog, confirm] = useConfirm();

  const sheet = file?.sheets[sheetAt];
  const missing = fields.filter((f) => f.required && columns[f.key] === undefined);
  const ready = !!sheet && missing.length === 0;
  const rows = useMemo(
    () => (sheet && ready ? check(toRows(sheet, columns), choices) : []),
    [sheet, ready, columns, choices, check],
  );
  const count = (n: number) => `${n} ${things[n === 1 ? 0 : 1]}`;
  const records = rows.flatMap((r) => (kindOf(r) === 'new' && r.record ? [r.record] : []));
  const groups: Record<Kind | 'all', CheckedRow<T>[]> = {
    all: rows,
    new: rows.filter((r) => kindOf(r) === 'new'),
    check: rows.filter((r) => kindOf(r) === 'new' && r.notes.length > 0),
    problem: rows.filter((r) => kindOf(r) === 'problem'),
    exists: rows.filter((r) => kindOf(r) === 'exists'),
  };
  const kind = groups[show].length > 0 ? show : 'all';
  const shown = groups[kind].slice(0, limit);
  const unused = sheet?.headers.filter((h, i) => h && !Object.values(columns).includes(i)) ?? [];

  function openSheet(sheets: SheetData[], at: number) {
    setSheetAt(at);
    setColumns(matchColumns(sheets[at]!.headers, fields));
    setChoices({});
    setShow('all');
    setLimit(PAGE);
  }

  async function open(chosen: File | undefined) {
    if (!chosen) return;
    setError(null);
    setDone(null);
    setFile(null);
    setBusy(true);
    try {
      const sheets = await readWorkbook(chosen);
      if (sheets.length === 0) throw new Error('empty');
      // Start on the sheet that has most of the columns.
      const matches = sheets.map((s) => Object.keys(matchColumns(s.headers, fields)).length);
      openSheet(sheets, matches.indexOf(Math.max(...matches)));
      setFile({ name: chosen.name, sheets });
    } catch {
      setError('This file could not be read. Choose an Excel file (.xlsx) with column titles in its first row.');
    } finally {
      setBusy(false);
    }
  }

  async function add() {
    const left = [
      groups.exists.length > 0 && `${count(groups.exists.length)} already in the Hub will be skipped.`,
      groups.problem.length > 0 && `${count(groups.problem.length)} with problems will be left out.`,
    ].filter(Boolean);
    const ok = await confirm({
      title: `Add ${count(records.length)}?`,
      text: ['They show at once for everyone. Nothing already in the Hub changes.', ...left].join(' '),
      action: 'Add',
      icon: Plus,
      tone: 'green',
    });
    if (!ok) return;
    setBusy(true);
    setError(null);
    try {
      await save(records);
      setDone(`${count(records.length)} added.`);
      setFile(null);
    } catch (e) {
      setError(`Nothing was added. ${friendlyError(e, rules)}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="hh-stack">
      <div className="hh-title">
        <h1>{title}</h1>
        {file && (
          <div className="hh-row">
            <FileButton onFile={open} disabled={busy}>
              Other file
            </FileButton>
            <Button kind="primary" icon={Plus} disabled={busy || records.length === 0} onClick={() => void add()}>
              {busy ? 'Adding…' : `Add ${records.length}`}
            </Button>
          </div>
        )}
      </div>
      {error && <Notice kind="error">{error}</Notice>}
      {done && <Notice kind="success">{done}</Notice>}

      {!file && (
        <DropArea onFile={open}>
          <Empty icon={FileSpreadsheet} tone="green" title={busy ? 'Reading…' : 'Choose an Excel file'}>
            <p className="hh-muted">You see a preview first. Nothing is saved until you confirm.</p>
            <FileButton primary onFile={open} disabled={busy}>
              Choose file
            </FileButton>
          </Empty>
        </DropArea>
      )}

      {file && sheet && (
        <>
          {file.sheets.length > 1 && (
            <div className="hh-field">
              <label htmlFor="im-sheet">Sheet</label>
              <select id="im-sheet" value={sheetAt} onChange={(e) => openSheet(file.sheets, Number(e.target.value))}>
                {file.sheets.map((s, i) => (
                  <option key={s.name} value={i}>
                    {s.name} ({s.rows.length} rows)
                  </option>
                ))}
              </select>
            </div>
          )}
          {missing.length > 0 && (
            <Notice kind="error">Say which column holds: {missing.map((f) => f.label.toLowerCase()).join(', ')}.</Notice>
          )}
          <Disclosure
            key={`${file.name}|${sheetAt}`}
            title="Columns"
            icon={TableProperties}
            tone="blue"
            open={missing.length > 0}
            count={`${Object.values(columns).filter((c) => c !== undefined).length} of ${fields.length}`}
          >
            <div className="hh-stack">
              <div className="hh-fields">
                {fields.map((f) => (
                  <div key={f.key} className="hh-field">
                    <label htmlFor={`im-${f.key}`}>{f.label}</label>
                    <select
                      id={`im-${f.key}`}
                      value={columns[f.key] ?? ''}
                      onChange={(e) =>
                        setColumns({ ...columns, [f.key]: e.target.value === '' ? undefined : Number(e.target.value) })
                      }
                    >
                      <option value="">{f.required ? 'Choose…' : 'Not in this file'}</option>
                      {sheet.headers.map((h, i) =>
                        h ? (
                          <option key={i} value={i}>
                            {h}
                          </option>
                        ) : null,
                      )}
                    </select>
                  </div>
                ))}
              </div>
              {unused.length > 0 && <p className="hh-meta">Not used: {unused.join(', ')}</p>}
            </div>
          </Disclosure>
          {ready && (
            <section className="hh-card hh-stack">
              <h2>
                {rows.length} {rows.length === 1 ? 'row' : 'rows'} in {file.name}
              </h2>
              <div className="hh-scroll-x">
                <Segmented
                  label="Show"
                  value={kind}
                  onChange={(k) => {
                    setShow(k);
                    setLimit(PAGE);
                  }}
                  options={(
                    [
                      ['all', 'All', undefined],
                      ['new', 'New', 'green'],
                      ['check', 'To check', 'amber'],
                      ['problem', 'Problems', 'red'],
                      ['exists', 'Already here', 'stone'],
                    ] as const
                  )
                    .filter(([k]) => k === 'all' || groups[k].length > 0)
                    .map(([value, label, tone]) => ({ value, label: `${label} ${groups[value].length}`, tone }))}
                />
              </div>
              <ul className="hh-plain">
                {shown.map((r) => (
                  <li key={r.line}>
                    <Row row={r} onChoice={(value) => setChoices({ ...choices, [r.line]: value })} />
                  </li>
                ))}
              </ul>
              {groups[kind].length > shown.length && (
                <div>
                  <Button small icon={ChevronDown} onClick={() => setLimit(Infinity)}>
                    Show all {groups[kind].length}
                  </Button>
                </div>
              )}
            </section>
          )}
        </>
      )}
      {confirmDialog}
    </div>
  );
}

function Row<T>({ row, onChoice }: { row: CheckedRow<T>; onChoice: (value: string) => void }) {
  const kind = kindOf(row);
  // Filled in only once opened: hundreds of rows with long choices would be slow.
  const [opened, setOpened] = useState(false);
  return (
    <details className="hh-fold" onToggle={(e) => e.currentTarget.open && setOpened(true)}>
      <summary>
        <strong>{row.title}</strong>
        <span className="hh-meta">{row.problems[0] ?? row.notes[0] ?? row.meta}</span>
        {kind === 'problem' && <Chip tone="red">Problem</Chip>}
        {kind === 'exists' && <Chip>Already here</Chip>}
        {kind === 'new' && row.notes.length > 0 && <Chip tone="amber">Check</Chip>}
        <ChevronDown className="hh-mark-open" aria-hidden="true" />
      </summary>
      {opened && <RowDetails row={row} onChoice={onChoice} />}
    </details>
  );
}

function RowDetails<T>({ row, onChoice }: { row: CheckedRow<T>; onChoice: (value: string) => void }) {
  return (
    <div className="hh-fold__body hh-stack">
      {[...row.problems, ...row.notes].length > 0 && (
        <Notice kind={row.problems.length ? 'error' : 'info'}>
          {[...row.problems, ...row.notes].map((p) => (
            <p key={p}>{p}</p>
          ))}
        </Notice>
      )}
      {row.choice && (
        <div className="hh-field">
          <label htmlFor={`im-choice-${row.line}`}>{row.choice.label}</label>
          <select id={`im-choice-${row.line}`} value={row.choice.value} onChange={(e) => onChoice(e.target.value)}>
            {row.choice.options.map((o) => (
              <option key={o}>{o}</option>
            ))}
          </select>
        </div>
      )}
      <dl className="hh-diff">
        <div>
          <dt>row</dt>
          <dd>{row.line}</dd>
        </div>
        {row.details.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value || <span className="hh-muted">empty</span>}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/** A real file input under something that looks like the other buttons. */
function FileButton({
  primary,
  disabled,
  onFile,
  children,
}: {
  primary?: boolean;
  disabled?: boolean;
  onFile: (file: File | undefined) => void;
  children: string;
}) {
  return (
    <label className={`hh-button hh-button--${primary ? 'primary' : 'plain'} hh-file`}>
      <Upload aria-hidden="true" />
      <span className="hh-text">{children}</span>
      <input
        type="file"
        accept=".xlsx"
        disabled={disabled}
        onChange={(e) => {
          onFile(e.target.files?.[0]);
          // So that the same file can be chosen again after correcting it.
          e.target.value = '';
        }}
      />
    </label>
  );
}

function DropArea({ onFile, children }: { onFile: (file: File | undefined) => void; children: ReactNode }) {
  const [over, setOver] = useState(false);
  const on = (isOver: boolean) => (e: DragEvent) => {
    e.preventDefault();
    setOver(isOver);
  };
  return (
    <div
      className="hh-card hh-drop"
      data-over={over || undefined}
      onDragOver={on(true)}
      onDragLeave={on(false)}
      onDrop={(e) => {
        on(false)(e);
        onFile(e.dataTransfer.files[0]);
      }}
    >
      {children}
    </div>
  );
}
