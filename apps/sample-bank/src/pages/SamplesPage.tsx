import { useMemo, useRef, useState } from 'react';
import { shortDay, type SampleRow, type SampleStatus } from 'core/data';
import { Button, ButtonLink, Chip, Empty, IconButton, Notice, PendingChip, Pick, SidePanel, Skeleton, useToast } from 'core/ui';
import { Boxes, Check, ChevronDown, Download, Plus, Search, X } from 'core/ui/icons';
import { ActionBar } from '../ActionForm';
import { useBank, useSamples } from '../bank';
import { Code, Details } from '../Details';
import { fetchEverySample } from '../data';
import { bySample, isHere, meantSample, plural, sampleMatches } from '../logic';
import { STATUS_LOOKS, STATUSES } from '../looks';
import { Circle, StatusChip, Tick } from '../parts';
import { exportSamples, searchTexts } from '../rows';

interface View {
  query: string;
  status: SampleStatus | null;
  /** "2026 PUF" */
  batch: string;
  place: string;
}

/** What the list looked like last, so that coming back finds it the same. */
let lastView: View = { query: '', status: null, batch: '', place: '' };
const PAGE = 60;

/** Every sample of every year: find them, choose many, and say once what happened. */
export function SamplesPage() {
  const bank = useBank();
  const { projects, samplers, places, placeName, reasonName, site, mayEdit, chosen, choose } = bank;
  const toast = useToast();
  const { rows, error } = useSamples('all', fetchEverySample);
  const [view, setView] = useState(lastView);
  const [shownMax, setShownMax] = useState(PAGE);
  const [open, setOpen] = useState<string | null>(null);
  const lastTick = useRef<string | null>(null);

  function change(part: Partial<View>) {
    lastView = { ...view, ...part };
    setView(lastView);
    setShownMax(PAGE);
  }

  const sorted = useMemo(() => {
    const network = (r: SampleRow) => projects.findIndex((p) => p.id === r.project_id);
    const code = (r: SampleRow) => site(r.site_id)?.short_code ?? '~';
    return [...(rows ?? [])].sort((a, b) => b.year - a.year || network(a) - network(b) || code(a).localeCompare(code(b)) || bySample(samplers)(a, b));
  }, [rows, projects, site, samplers]);
  const texts = useMemo(() => searchTexts(rows ?? [], bank), [rows, bank]);
  const found = useMemo(
    () =>
      sorted.filter(
        (r) =>
          (!view.status || r.status === view.status) &&
          (!view.batch || `${r.year} ${r.sampler}` === view.batch) &&
          (!view.place || r.place === view.place) &&
          (!view.query.trim() || sampleMatches(view.query, r, texts.get(r.id)!)),
      ),
    [sorted, view, texts],
  );
  const meant = meantSample(view.query, found.filter((r) => !chosen.has(r.id)));
  const allChosen = found.length > 0 && found.every((r) => chosen.has(r.id));
  const batches = [...new Set(sorted.map((r) => `${r.year} ${r.sampler}`))];
  const inPlace = (code: string) => sorted.filter((r) => r.place === code).length;
  const opened = sorted.find((r) => r.id === open);

  function tick(row: SampleRow, shift: boolean) {
    const from = shift ? found.findIndex((r) => r.id === lastTick.current) : -1;
    const to = found.indexOf(row);
    if (from >= 0) choose(found.slice(Math.min(from, to), Math.max(from, to) + 1), true);
    else choose([row]);
    lastTick.current = row.id;
  }
  function onEnter() {
    if (!view.query.trim()) return;
    if (!mayEdit) return void (meant && setOpen(meant.id));
    if (!meant) return toast({ kind: 'hint', text: found.length ? `${plural(found.length, 'sample')} fit: type more, or tick them` : 'Nothing found' });
    choose([meant], true);
    change({ query: '' });
    toast({ text: `${meant.sample_code} chosen` });
  }

  return (
    <div className="hh-stack">
      <div className="hh-title">
        <h1>Samples</h1>
        {rows && <Chip>{found.length === sorted.length ? sorted.length.toLocaleString('en') : `${found.length.toLocaleString('en')} of ${sorted.length.toLocaleString('en')}`}</Chip>}
        <div className="hh-row">
          {found.length > 0 && <IconButton icon={Download} label="Save these as a file for Excel" onClick={() => exportSamples(found, bank, 'samples')} />}
          {mayEdit && (
            <ButtonLink icon={Plus} href="#/add">
              Add samples
            </ButtonLink>
          )}
        </div>
      </div>
      {error && <Notice kind="error">{error}</Notice>}
      {!rows && !error && <Skeleton rows={8} label="Loading samples…" />}
      {rows && sorted.length === 0 && <Empty icon={Boxes} tone="blue" title="No samples yet" />}
      {rows && sorted.length > 0 && (
        <>
          <div className="hh-stack" role="search">
            <div className="hh-input">
              <Search aria-hidden="true" />
              <input
                className="hh-control"
                type="search"
                autoComplete="off"
                aria-label="Search samples"
                placeholder="AF05 Q2, site, comment, partner…"
                value={view.query}
                onChange={(e) => change({ query: e.target.value })}
                onKeyDown={(e) => e.key === 'Enter' && onEnter()}
              />
            </div>
            <div className="sb-scroll" role="group" aria-label="Status">
              {STATUSES.map((s) => (
                <Pick key={s} icon={STATUS_LOOKS[s].icon} tone={STATUS_LOOKS[s].tone} on={view.status === s} onClick={() => change({ status: view.status === s ? null : s })}>
                  {STATUS_LOOKS[s].label}
                </Pick>
              ))}
            </div>
            <div className="sb-selects">
              <select className="hh-control" aria-label="Year and sampler" value={view.batch} onChange={(e) => change({ batch: e.target.value })}>
                <option value="">All years and samplers</option>
                {batches.map((b) => (
                  <option key={b}>{b}</option>
                ))}
              </select>
              <select className="hh-control" aria-label="Freezer" value={view.place} onChange={(e) => change({ place: e.target.value })}>
                <option value="">All freezers</option>
                {places.map((p) => (
                  <option key={p.code} value={p.code}>
                    {p.label} ({inPlace(p.code)})
                  </option>
                ))}
              </select>
            </div>
          </div>
          {mayEdit && (
            <div className="hh-row">
              <Button small icon={allChosen ? X : Check} disabled={!found.length} onClick={() => choose(found, !allChosen)}>
                {allChosen ? 'Choose none of these' : `Choose all ${found.length.toLocaleString('en')}`}
              </Button>
              <span className="hh-meta">
                {meant ? (
                  <>
                    <kbd>Enter</kbd> chooses <strong>{meant.sample_code}</strong>, ready for the next one
                  </>
                ) : view.query.trim() ? (
                  'Tick them, or type more, like AF05 Q2 2026, until Enter can choose one'
                ) : (
                  'Tick what you work with, or type its code and press Enter'
                )}
              </span>
            </div>
          )}
          <p className="hh-visually-hidden" aria-live="polite">
            {found.length} found
          </p>
          {found.length === 0 && <Empty title="Nothing found" />}
          <ul className="sb-rows" aria-label="Samples">
            {found.slice(0, shownMax).map((r) => (
              <li key={r.id} className="sb-row" data-chosen={chosen.has(r.id) || undefined} data-open={open === r.id || undefined}>
                {mayEdit && <Tick label={`Choose ${r.sample_code}`} checked={chosen.has(r.id)} onTick={(shift) => tick(r, shift)} />}
                <Circle sample={r} />
                <span className="sb-row__text">
                  <button type="button" onClick={() => setOpen(open === r.id ? null : r.id)}>
                    <Code code={r.sample_code} />
                  </button>
                  <span className="hh-meta">
                    {[
                      site(r.site_id)?.name,
                      placeName(r.place),
                      r.status === 'received' && r.received_on ? `Received ${shortDay(r.received_on)}` : !isHere(r.status) || !r.status_on ? null : `${STATUS_LOOKS[r.status].label} ${shortDay(r.status_on)}`,
                      reasonName(r.status_reason),
                      r.status_detail,
                      r.notes,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </span>
                <PendingChip pending={r.needs_review || r.event_needs_review} />
                <span className="sb-row__status">
                  <StatusChip status={r.status} />
                </span>
              </li>
            ))}
          </ul>
          {found.length > shownMax && (
            <div className="hh-row sb-center">
              <Button icon={ChevronDown} onClick={() => setShownMax(shownMax + 2 * PAGE)}>
                Show more ({(found.length - shownMax).toLocaleString('en')})
              </Button>
            </div>
          )}
        </>
      )}
      <ActionBar />
      {opened && (
        <SidePanel label={opened.sample_code} onClose={() => setOpen(null)}>
          <Details key={opened.id} sample={opened} others={sorted} onOpen={setOpen} onClose={() => setOpen(null)} />
        </SidePanel>
      )}
    </div>
  );
}
