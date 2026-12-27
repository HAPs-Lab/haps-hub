import { useCallback, useMemo, useRef, useState } from 'react';
import { dayText, SAMPLE_EVENT_LABELS, type SampleEventKind, type SampleRow } from 'core/data';
import { Button, ButtonLink, Chip, DateField, Empty, IconButton, Notice, Popover, SidePanel, Skeleton } from 'core/ui';
import { Boxes, Check, ChevronDown, ChevronUp, Clock, Copy, Download, History, MessageSquareText, Plus, Search, TriangleAlert, Undo2 } from 'core/ui/icons';
import { ActionBar, ActionForm } from '../ActionForm';
import { useActions, useBank, useSamples, type Actions } from '../bank';
import { DeployedField, Details, RetrievedField } from '../Details';
import { fetchYear } from '../data';
import { bySample, doubt, isHere, isIncomplete, needsLetter, plural, sampleMatches, samplingDays } from '../logic';
import { STATUS_LOOKS, STATUSES } from '../looks';
import { Circle, FreezerField, SamplerPill, ScopeBar, SiteInfo, StatusChip, Tick } from '../parts';
import { exportSamples, searchTexts } from '../rows';

type Column = 'site' | 'sampler' | 'deployed' | 'retrieved' | 'days' | 'returned' | 'received' | 'place' | 'status';
const COLUMNS: [Column, string][] = [
  ['site', 'Site'],
  ['sampler', 'Sampler'],
  ['deployed', 'Deployed'],
  ['retrieved', 'Retrieved'],
  ['days', 'Days'],
  ['returned', 'Returned'],
  ['received', 'Received'],
  ['place', 'Freezer'],
  ['status', 'Status'],
];

/** What a column is sorted by; null goes last. */
const VALUES: Record<Exclude<Column, 'site'>, (r: SampleRow, samplers: string[]) => string | number | null> = {
  sampler: (r, samplers) => samplers.indexOf(r.sampler),
  deployed: (r) => r.deployed_on,
  retrieved: (r) => r.retrieved_on,
  days: (r) => samplingDays(r),
  returned: (r) => (isHere(r.status) ? 0 : r.status === 'not_received' ? 1 : null),
  received: (r) => r.received_on,
  place: (r) => r.place,
  status: (r) => STATUSES.indexOf(r.status),
};

/**
 * One year of a network as a bar per sample, in the order things happen: where it was, when,
 * and where it is now. Everything is changed in place.
 */
export function TablePage() {
  const bank = useBank();
  const { scope, samplers, site, projects, mayEdit, chosen, choose } = bank;
  const { projectId, year, sampler } = scope;
  const load = useCallback(() => fetchYear(projectId, year), [projectId, year]);
  const { rows, error } = useSamples(`${projectId}|${year}`, load);
  const actions = useActions();
  const [query, setQuery] = useState('');
  const [toCheck, setToCheck] = useState(false);
  const [sort, setSort] = useState<{ by: Column; down: boolean }>({ by: 'site', down: false });
  const [open, setOpen] = useState<string | null>(null);
  const lastTick = useRef<string | null>(null);

  // Lab blanks belong to an extraction, not to a site: they are in Samples.
  const all = useMemo(() => (rows ?? []).filter((r) => r.kind !== 'lab_blank'), [rows]);
  const here = useMemo(() => samplers.filter((s) => all.some((r) => r.sampler === s)), [all, samplers]);
  const checks = useMemo(
    () => new Set(all.filter((r) => isIncomplete(r) || doubt(r) || r.needs_review || r.event_needs_review || needsLetter(all, r)).map((r) => r.id)),
    [all],
  );
  const inScope = useMemo(() => all.filter((r) => !sampler || r.sampler === sampler), [all, sampler]);
  const texts = useMemo(() => searchTexts(all, bank), [all, bank]);
  const shown = useMemo(() => {
    const code = (r: SampleRow) => site(r.site_id)?.short_code ?? '';
    const normal = (a: SampleRow, b: SampleRow) => code(a).localeCompare(code(b)) || bySample(samplers)(a, b);
    const { by, down } = sort;
    const turn = down ? -1 : 1;
    return inScope
      .filter((r) => (!toCheck || checks.has(r.id)) && (!query.trim() || sampleMatches(query, r, texts.get(r.id)!)))
      .sort((a, b) => {
        if (by === 'site') return turn * code(a).localeCompare(code(b)) || normal(a, b);
        const [x, y] = [VALUES[by](a, samplers), VALUES[by](b, samplers)];
        // What is empty stays at the end either way.
        if (x === null || y === null) return Number(x === null) - Number(y === null) || normal(a, b);
        return turn * (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'en', { numeric: true })) || normal(a, b);
      });
  }, [inScope, sort, toCheck, checks, query, samplers, site, texts]);
  const nChecks = inScope.filter((r) => checks.has(r.id)).length;
  const nChosen = shown.filter((r) => chosen.has(r.id)).length;
  const opened = all.find((r) => r.id === open);

  function tick(row: SampleRow, shift: boolean) {
    const from = shift ? shown.findIndex((r) => r.id === lastTick.current) : -1;
    const to = shown.indexOf(row);
    if (from >= 0) choose(shown.slice(Math.min(from, to), Math.max(from, to) + 1), true);
    else choose([row]);
    lastTick.current = row.id;
  }
  const toggle = useCallback((id: string) => setOpen((now) => (now === id ? null : id)), []);
  const network = projects.find((p) => p.id === projectId)?.code ?? '';

  return (
    <div className="hh-stack sb-wide">
      <div className="hh-title">
        <h1>Table</h1>
        {rows && <Chip>{plural(shown.length, 'sample')}</Chip>}
        <div className="hh-row">
          {shown.length > 0 && <IconButton icon={Download} label="Save the table as a file for Excel" onClick={() => exportSamples(shown, bank, `samples_${network}_${year}`)} />}
          {mayEdit && (
            <ButtonLink icon={Plus} href="#/add">
              Add samples
            </ButtonLink>
          )}
        </div>
      </div>
      <ScopeBar samplers={here}>
        {all.length > 0 && (
          <>
            <div className="hh-input sb-grow">
              <Search aria-hidden="true" />
              <input className="hh-control" type="search" autoComplete="off" aria-label="Find in the table" placeholder="Find" value={query} onChange={(e) => setQuery(e.target.value)} />
            </div>
            <button type="button" className="hh-pick" data-tone="amber" aria-pressed={toCheck} onClick={() => setToCheck(!toCheck)}>
              <TriangleAlert aria-hidden="true" />
              <span className="hh-text">To check ({nChecks})</span>
            </button>
          </>
        )}
      </ScopeBar>
      {error && <Notice kind="error">{error}</Notice>}
      {!rows && !error && <Skeleton rows={8} label="Loading samples…" />}
      {rows && all.length === 0 && (
        <div className="hh-card">
          <Empty icon={Boxes} tone="blue" title={`No ${network} samples in ${year} yet`}>
            {mayEdit && (
              <ButtonLink kind="primary" icon={Plus} href="#/add">
                Add samples
              </ButtonLink>
            )}
          </Empty>
        </div>
      )}
      {all.length > 0 && (
        <div className="sb-table" data-plain={!mayEdit || undefined}>
          <div className="sb-bar-row sb-bar-row--head">
            {mayEdit ? <Tick label="Choose all of these" checked={shown.length > 0 && nChosen === shown.length} mixed={nChosen > 0} onTick={() => choose(shown, nChosen < shown.length)} /> : <span />}
            <span />
            {COLUMNS.map(([by, label]) => (
              <button key={by} type="button" aria-pressed={sort.by === by} title={`Sort by ${label.toLowerCase()}`} onClick={() => setSort({ by, down: sort.by === by && !sort.down })}>
                {label}
                {sort.by === by && (sort.down ? <ChevronDown aria-hidden="true" /> : <ChevronUp aria-hidden="true" />)}
              </button>
            ))}
            <span>Comment</span>
          </div>
          <ul aria-label={`${network} samples of ${year}`} data-by-site={sort.by === 'site' || undefined}>
            {shown.map((r, i) => (
              <Bar
                key={r.id}
                row={r}
                sameSite={sort.by === 'site' && shown[i - 1]?.site_id === r.site_id}
                lonely={needsLetter(all, r)}
                chosen={chosen.has(r.id)}
                open={open === r.id}
                actions={actions}
                onTick={tick}
                onOpen={toggle}
              />
            ))}
          </ul>
          {shown.length === 0 && <Empty title={toCheck && !query ? 'Nothing to check' : 'Nothing found'} />}
        </div>
      )}
      <ActionBar />
      {opened && (
        <SidePanel label={opened.sample_code} onClose={() => setOpen(null)}>
          <Details key={opened.id} sample={opened} others={all} onOpen={setOpen} onClose={() => setOpen(null)} />
        </SidePanel>
      )}
    </div>
  );
}

function Bar({
  row: r,
  sameSite,
  lonely,
  chosen,
  open,
  actions,
  onTick,
  onOpen,
}: {
  row: SampleRow;
  /** The site above is the same, so its name steps back. */
  sameSite: boolean;
  /** Has no letter although there is a second one. */
  lonely: boolean;
  chosen: boolean;
  open: boolean;
  actions: Actions;
  onTick: (row: SampleRow, shift: boolean) => void;
  onOpen: (id: string) => void;
}) {
  const { site, mayEdit } = useBank();
  const s = site(r.site_id)!;
  const here = isHere(r.status);
  const missing = isIncomplete(r);
  const inFreezer = !!r.place || r.status === 'received';
  const days = samplingDays(r);
  const problem = doubt(r);
  const waits = r.needs_review || r.event_needs_review;
  return (
    <li className="sb-bar-row" data-chosen={chosen || undefined} data-open={open || undefined} data-more={sameSite || undefined}>
      {mayEdit ? <Tick label={`Choose ${r.sample_code}`} checked={chosen} onTick={(shift) => onTick(r, shift)} /> : <span />}
      <button type="button" className="sb-bar-row__dot" aria-label={`Details of ${r.sample_code}`} title={r.sample_code} onClick={() => onOpen(r.id)}>
        <Circle sample={r} />
      </button>
      <a className="sb-bar-row__site" href={`#/site/${s.id}`} title={`Everything from ${s.site_code}`}>
        <strong>{s.short_code}</strong>
        <span>{s.name}</span>
      </a>
      <span className="sb-bar-row__sampler">
        <SamplerPill sampler={r.sampler} />
      </span>
      <span className="sb-bar-row__deployed" data-label="Deployed">
        <DeployedField compact sample={r} missing={missing} disabled={!mayEdit} onChange={(change) => void actions.edit(r, change)} />
      </span>
      <span className="sb-bar-row__retrieved" data-label="Retrieved">
        <RetrievedField compact sample={r} missing={missing} disabled={!mayEdit} onChange={(change) => void actions.edit(r, change)} />
      </span>
      <span className="sb-bar-row__days" data-problem={problem ? true : undefined} title={problem ?? undefined}>
        {days !== null && (
          <>
            {days}
            <small>days</small>
          </>
        )}
        {problem && <span className="hh-visually-hidden">{problem}</span>}
      </span>
      <Returned row={r} disabled={!mayEdit} onReceived={() => void actions.receive(r)} onClear={() => void actions.clearAnswer(r)} />
      <span className="sb-bar-row__received" data-label={here ? 'Received' : undefined}>
        {here && r.received_event_id && (
          <DateField compact label="Received" day={r.received_on} otherYear={r.year} disabled={!mayEdit} onChange={({ day }) => void actions.setReceived(r, day)} />
        )}
      </span>
      <span className="sb-bar-row__place" data-label={inFreezer ? 'Freezer' : undefined}>
        {inFreezer && <FreezerField compact value={r.place} missing={missing} disabled={!mayEdit} onChange={(place) => void actions.setPlace(r, place)} />}
      </span>
      <StatusButton row={r} disabled={!mayEdit} />
      <Comment key={r.notes} row={r} disabled={!mayEdit} onSave={(notes) => void actions.edit(r, { notes })} />
      <span className="sb-bar-row__icons">
        {(waits || lonely) && (
          <IconButton small icon={waits ? Clock : Copy} label={waits ? 'Waits for an editor' : 'There is another one here: add the letter A?'} className="hh-button--bare sb-attention" onClick={() => onOpen(r.id)} />
        )}
        <SiteInfo site={s} />
        <IconButton small icon={History} label="Details and history" className="hh-button--bare" onClick={() => onOpen(r.id)} />
      </span>
    </li>
  );
}

/**
 * Y records that it arrived today; N asks why it did not. Pressing the other letter corrects
 * the answer, and pressing the same one offers to take it back.
 */
function Returned({ row: r, disabled, onReceived, onClear }: { row: SampleRow; disabled: boolean; onReceived: () => void; onClear: () => void }) {
  const [asking, setAsking] = useState<{ anchor: HTMLElement; what: 'why' | 'clear' } | null>(null);
  const here = isHere(r.status);
  const missing = r.status === 'not_received';
  // More happened to it since: that has to be taken back first, in its history.
  const later = here && r.status !== 'received';
  const ask = (what: 'why' | 'clear') => (e: React.MouseEvent<HTMLElement>) => setAsking(asking?.what === what ? null : { anchor: e.currentTarget, what });
  return (
    <span className="sb-bar-row__returned" role="group" aria-label="Returned" title={later ? `${STATUS_LOOKS[r.status].label} since. To correct its arrival, take that back in its details first.` : undefined}>
      <button
        type="button"
        data-tone="green"
        aria-pressed={here}
        aria-label="Yes, it arrived"
        aria-expanded={here ? asking?.what === 'clear' : undefined}
        disabled={disabled || later}
        onClick={here ? ask('clear') : onReceived}
      >
        Y
      </button>
      <button
        type="button"
        data-tone="coral"
        aria-pressed={missing}
        aria-label="No, it did not arrive"
        aria-expanded={!!asking && (missing || asking.what === 'why')}
        disabled={disabled || later}
        onClick={ask(missing ? 'clear' : 'why')}
      >
        N
      </button>
      {asking?.what === 'why' && <Happened anchor={asking.anchor} row={r} first="not_received" onClose={() => setAsking(null)} />}
      {asking?.what === 'clear' && (
        <Popover anchor={asking.anchor} label="Returned" onClose={() => setAsking(null)}>
          <Now row={r} />
          <div className="hh-row">
            <Button
              small
              icon={Undo2}
              onClick={() => {
                setAsking(null);
                onClear();
              }}
            >
              Take it back
            </Button>
          </div>
        </Popover>
      )}
    </span>
  );
}

function StatusButton({ row: r, disabled }: { row: SampleRow; disabled: boolean }) {
  const { reasonName } = useBank();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const { label, tone, icon: Icon } = STATUS_LOOKS[r.status];
  const more = [r.status_on && dayText(r.status_on), reasonName(r.status_reason), r.status_detail].filter(Boolean).join(', ');
  return (
    <>
      <button
        type="button"
        className="sb-status"
        data-tone={tone}
        data-status={r.status}
        title={[label, more].filter(Boolean).join(', ')}
        aria-label={`${label}${more ? `, ${more}` : ''}. Say what happened`}
        aria-expanded={!!anchor}
        disabled={disabled}
        onClick={(e) => setAnchor(anchor ? null : e.currentTarget)}
      >
        <Icon aria-hidden="true" />
        <span>{label}</span>
        {!disabled && <ChevronDown aria-hidden="true" />}
      </button>
      {anchor && <Happened anchor={anchor} row={r} onClose={() => setAnchor(null)} />}
    </>
  );
}

/** The status in full, as the table may only have room for its icon. */
function Now({ row: r }: { row: SampleRow }) {
  const { placeName, reasonName } = useBank();
  const more = [r.status_on && dayText(r.status_on), reasonName(r.status_reason), r.status_detail, placeName(r.place)].filter(Boolean).join(' · ');
  return (
    <div className="hh-row sb-now">
      <StatusChip status={r.status} />
      {more && <span className="hh-meta">{more}</span>}
    </div>
  );
}

function Happened({ anchor, row, first, onClose }: { anchor: HTMLElement; row: SampleRow; first?: SampleEventKind; onClose: () => void }) {
  return (
    <Popover anchor={anchor} label={first ? SAMPLE_EVENT_LABELS[first] : 'What happened?'} wide onClose={onClose}>
      <Now row={row} />
      <strong>{first ? 'Why was it not received?' : 'What happened?'}</strong>
      <ActionForm rows={[row]} first={first} only={!!first} onSaved={onClose} />
    </Popover>
  );
}

/** One line, with what is known about a missing or shipped sample; it opens to read or change. */
function Comment({ row: r, disabled, onSave }: { row: SampleRow; disabled: boolean; onSave: (notes: string | null) => void }) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [text, setText] = useState(r.notes ?? '');
  const { reasonName } = useBank();
  const about = [reasonName(r.status_reason), r.status_detail].filter(Boolean).join(': ');
  const all = [about, r.notes].filter(Boolean).join(' · ');
  function close(dropped: boolean) {
    setAnchor(null);
    const next = text.trim() || null;
    if (dropped) setText(r.notes ?? '');
    else if (next !== r.notes) onSave(next);
  }
  if (disabled && !all) return <span className="sb-comment" />;
  return (
    <>
      <button type="button" className="sb-comment" data-empty={!all || undefined} title={all || 'Add a comment'} aria-label={all ? `Comment: ${all}` : 'Add a comment'} aria-expanded={!!anchor} onClick={(e) => (anchor ? close(false) : setAnchor(e.currentTarget))}>
        <MessageSquareText aria-hidden="true" />
        <span>{all}</span>
      </button>
      {anchor && (
        <Popover anchor={anchor} label="Comment" onClose={close}>
          {about && <p>{about}</p>}
          {disabled ? (
            <p>{r.notes}</p>
          ) : (
            <>
              <label className="hh-field">
                <span className="hh-label">Comment</span>
                <textarea rows={3} data-autofocus value={text} onChange={(e) => setText(e.target.value)} />
              </label>
              <div className="hh-row hh-row--end">
                <Button small kind="primary" icon={Check} onClick={() => close(false)}>
                  Done
                </Button>
              </div>
            </>
          )}
        </Popover>
      )}
    </>
  );
}
