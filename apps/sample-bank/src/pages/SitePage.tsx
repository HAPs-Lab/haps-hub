import { useCallback, useMemo, useState } from 'react';
import { shortDay, type Sample, type SampleRow } from 'core/data';
import { BackLink, Button, DateField, IconButton, Notice, PendingChip, SidePanel, Skeleton, useLeaveGuard, useToast } from 'core/ui';
import { Ban, Check, PackageCheck, Plus, TriangleAlert, X } from 'core/ui/icons';
import { Reasons } from '../ActionForm';
import { rememberPlace, useActions, useBank, useSamples } from '../bank';
import { Code, DeployedField, Details, RetrievedField } from '../Details';
import { fetchOfSite, saveParcel, type ParcelItem } from '../data';
import { bankError, bySample, doubt, isExpected, longName, plural, sampleCode, samplingDays, without, type Lettered, type SamplePlace } from '../logic';
import { goTo } from '../nav';
import { Circle, FreezerField, SamplerPill, SiteInfo, StatusChip } from '../parts';
import { PlaceForm } from '../PlaceForm';
import { parcelDay, parcelSaved } from './parcel';

type Values = Pick<Sample, 'deployed_on' | 'deployed_time' | 'retrieved_on' | 'retrieved_time' | 'notes'>;

/** What was entered about one sample of the parcel. */
interface Draft extends Values {
  answer: 'received' | 'not_received' | null;
  /** Only when it goes in another freezer than the rest. */
  place: string | null;
  reason: string | null;
  detail: string;
}

/** A sample of the parcel that nobody expected. */
interface Extra {
  key: string;
  place: SamplePlace;
  replicate: string | null;
}

/** One line of the parcel: a sample that is in the bank, or an extra one. */
interface Line extends Lettered {
  key: string;
  kind: 'sample' | 'field_blank';
  quarter: number;
  code: string;
  row: SampleRow | null;
}

const NOTHING: Values = { deployed_on: null, deployed_time: null, retrieved_on: null, retrieved_time: null, notes: null };

/**
 * One site: what came in its parcel, and everything else from it. Expected are the samples
 * of one year, the one on screen before; a click adds those still missing from another.
 */
export function SitePage({ siteId, ofYear }: { siteId: string; ofYear?: number }) {
  const bank = useBank();
  const { site: siteOf, projects, samplers, reasons, mayEdit, changed, scope, setScope, usualPlace } = bank;
  const toast = useToast();
  const { undoing } = useActions();
  const load = useCallback(() => fetchOfSite(siteId), [siteId]);
  const { rows, error } = useSamples(siteId, load);
  const site = siteOf(siteId);
  const year = ofYear ?? scope.year;

  const [on, setOn] = useState(parcelDay);
  const [place, setPlace] = useState(() => usualPlace('received'));
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [extras, setExtras] = useState<Extra[]>([]);
  const [otherYears, setOtherYears] = useState<ReadonlySet<number>>(new Set());
  // Undefined until somebody opens or closes it: open by itself when there is nothing at all.
  const [adding, setAdding] = useState<boolean | undefined>(undefined);
  const [turnedUp, setTurnedUp] = useState<ReadonlySet<string>>(new Set());
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const answered = Object.values(drafts).filter((d) => d.answer).length;
  const leaveDialog = useLeaveGuard(answered > 0);

  const sorted = useMemo(() => [...(rows ?? [])].sort((a, b) => a.year - b.year || bySample(samplers)(a, b)), [rows, samplers]);
  if (!site) return <Notice kind="error">This site was not found. <a href="#/">See the shipments</a>.</Notice>;

  // What was sent comes first; what is only planned is rarely in a parcel.
  const expected = sorted
    .filter((r) => (isExpected(r.status) && (r.year === year || otherYears.has(r.year))) || (r.status === 'not_received' && turnedUp.has(r.id)))
    .sort((a, b) => Number(a.status === 'planned') - Number(b.status === 'planned'));
  // Kits of a later year that were not sent yet cannot come back.
  const missing = sorted.filter((r) => !expected.includes(r) && isExpected(r.status) && (r.status === 'sent' || r.year < year));
  const missingYears = [...new Set(missing.map((r) => r.year))];
  const lines: Line[] = [
    ...expected.map((r) => ({ ...r, key: r.id, kind: r.kind as Line['kind'], quarter: r.quarter!, code: r.sample_code, row: r })),
    ...extras.map((e) => ({ ...e.place, key: e.key, replicate: e.replicate, code: sampleCode(e.place, site, e.replicate), row: null })),
  ];
  // The newest year first, each in the usual order.
  const rest = sorted.filter((r) => !expected.includes(r)).sort((a, b) => b.year - a.year);
  const known = rest.filter((r) => r.year === year);
  const older = rest.filter((r) => r.year !== year);
  const opened = sorted.find((r) => r.id === open);
  const isAdding = mayEdit && !!rows && (adding ?? (lines.length === 0 && !known.length && !missingYears.length));

  const draftOf = (l: Line): Draft =>
    drafts[l.key] ?? { ...NOTHING, ...(l.row && pickValues(l.row)), answer: null, place: null, reason: reasons.find((r) => r.active)?.code ?? null, detail: '' };
  const change = (l: Line, part: Partial<Draft>) => setDrafts((all) => ({ ...all, [l.key]: { ...draftOf(l), ...all[l.key], ...part } }));
  const count = (answer: Draft['answer']) => lines.filter((l) => draftOf(l).answer === answer).length;
  const later = count(null);
  const unanswered = lines.filter((l) => !draftOf(l).answer);
  const likely = unanswered.some((l) => l.row?.status !== 'planned') ? unanswered.filter((l) => l.row?.status !== 'planned') : unanswered;

  /** The retrieval of the sample before it, which is usually the same visit. */
  function visitBefore(l: Line) {
    if (l.kind !== 'sample') return undefined;
    const earlier = [...sorted.filter((r) => !lines.some((x) => x.row === r)).map((r) => ({ ...r, values: r as Values })), ...lines.map((x) => ({ ...x, values: draftOf(x) as Values }))]
      .filter((x) => x.kind === 'sample' && x.sampler === l.sampler && x.year === l.year && x.quarter! < l.quarter && x.values.retrieved_on)
      .sort((a, b) => b.quarter! - a.quarter!)[0];
    return earlier && { quarter: earlier.quarter!, day: earlier.values.retrieved_on!, time: earlier.values.retrieved_time };
  }

  async function save() {
    const items = lines.flatMap((l): ParcelItem[] => {
      const d = draftOf(l);
      if (!d.answer) return [];
      const here = d.answer === 'received';
      const which = l.row ? { id: l.row.id, updated_at: l.row.updated_at } : { project_id: site!.project_id, site_id: siteId, kind: l.kind, year: l.year, quarter: l.quarter, sampler: l.sampler, replicate: l.replicate };
      return [
        {
          ...which,
          // Dates typed before "Not received" was pressed do not count.
          ...(here ? { ...pickValues(d), notes: d.notes?.trim() || null } : l.row ? pickValues(l.row) : NOTHING),
          event: d.answer,
          place: here ? (d.place ?? place) : null,
          reason: here ? null : d.reason,
          detail: here ? null : d.detail.trim() || null,
        } as ParcelItem,
      ];
    });
    setBusy(true);
    setProblem(null);
    try {
      const { added, events } = await saveParcel(items, on);
      parcelSaved(on);
      rememberPlace('received', place);
      const before = lines.flatMap((l) => (l.row && draftOf(l).answer ? [{ id: l.row.id, ...pickValues(l.row) }] : []));
      const lost = count('not_received');
      toast({
        text: `${site!.short_code}: ${count('received')} received${lost ? `, ${lost} not received` : ''}`,
        undo: () => void undoing({ events, samples: before, added })(),
      });
      // Back to the network of this site, in the year just worked on unless it is on screen already.
      if (scope.projectId !== site!.project_id) setScope({ projectId: site!.project_id, sampler: '' });
      changed();
      goTo('#/');
    } catch (e) {
      setProblem(bankError(e));
      setBusy(false);
      // Somebody else may have changed something: show it.
      changed();
    }
  }

  // A new sample is most likely like the newest one of that year.
  const latest = sorted.findLast((r) => r.year <= year);
  const onTurnedUp = mayEdit
    ? (r: SampleRow) => {
        setTurnedUp(new Set([...turnedUp, r.id]));
        setDrafts((all) => ({ ...all, [r.id]: { ...pickValues(r), answer: 'received', place: null, reason: null, detail: '' } }));
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    : undefined;
  return (
    <div className="hh-stack">
      <div className="hh-title">
        <BackLink href="#/" label="Shipments" />
        <h1>{site.site_code}</h1>
        <span className="hh-meta sb-beside">
          {site.name}, {site.country}
        </span>
        <div className="hh-row">
          <SiteInfo site={site} />
        </div>
      </div>
      {error && <Notice kind="error">{error}</Notice>}
      {!rows && !error && <Skeleton rows={4} label="Loading samples…" />}

      {rows && mayEdit && (
        <>
          {lines.length > 0 && (
            <section className="hh-card sb-parcel">
              <div className="hh-field">
                <span className="hh-label">Parcel arrived on</span>
                <DateField label="Parcel arrived on" day={on} quick={[{ label: 'Today', day: new Date().toLocaleDateString('en-CA') }]} onChange={({ day }) => setOn(day)} />
              </div>
              <div className="hh-field">
                <span className="hh-label">Goes in freezer</span>
                <FreezerField value={place} onChange={setPlace} />
              </div>
            </section>
          )}

          <div className="hh-row">
            <h2 className="hh-grow">{expected.some((r) => r.year === year) ? `Expected from ${year}` : lines.length ? 'In this parcel' : known.length ? `Nothing left to arrive from ${year}` : `Nothing from ${year} yet`}</h2>
            {likely.length > 1 && (
              <Button small kind="soft" icon={Check} onClick={() => likely.forEach((l) => change(l, { answer: 'received' }))}>
                All received
              </Button>
            )}
          </div>
          {lines.map((l) => (
            <ParcelLine
              key={l.key}
              line={l}
              draft={draftOf(l)}
              place={place}
              withYear={lines.some((x) => x.year !== year)}
              before={visitBefore(l)}
              onChange={(part) => change(l, part)}
              onRemove={l.row ? undefined : () => {
                setExtras((all) => all.filter((e) => e.key !== l.key));
                setDrafts((all) => without(all, l.key));
              }}
            />
          ))}
          {isAdding ? (
            <section className="hh-card sb-form">
              <div className="hh-row">
                <h3 className="hh-grow">Another sample in the parcel</h3>
                <IconButton small icon={X} label="Close" className="hh-button--bare" onClick={() => setAdding(false)} />
              </div>
              <PlaceForm
                key={extras.length}
                start={{ site_id: siteId, kind: 'sample', year, quarter: latest?.quarter ?? 1, sampler: latest?.sampler ?? samplers[0] ?? 'PUF' }}
                existing={[...sorted, ...extras.map((e) => ({ ...e.place, replicate: e.replicate }))]}
                action="Add to this parcel"
                icon={Plus}
                onSave={(where, replicate) => {
                  const key = `new-${extras.length}-${Date.now()}`;
                  setExtras([...extras, { key, place: where, replicate }]);
                  setDrafts((all) => ({ ...all, [key]: { ...NOTHING, answer: 'received', place: null, reason: null, detail: '' } }));
                  setAdding(false);
                }}
              />
            </section>
          ) : (
            <div className="hh-row">
              <Button icon={Plus} onClick={() => setAdding(true)}>
                Another sample in the parcel
              </Button>
              {missingYears.map((y) => (
                <Button key={y} icon={Plus} onClick={() => setOtherYears(new Set([...otherYears, y]))}>
                  {plural(missing.filter((r) => r.year === y).length, 'sample')} expected from {y}
                </Button>
              ))}
            </div>
          )}

          {lines.length > 0 && (
            <div className="sb-action sb-total">
              {problem && <Notice kind="error">{problem}</Notice>}
              <div className="hh-row">
                <p className="hh-grow">
                  <strong>
                    {count('received')} received{count('not_received') > 0 && `, ${count('not_received')} not received`}
                  </strong>
                  <span className="hh-meta">{later ? `${later} still expected later` : 'Everything is accounted for'}</span>
                </p>
                <Button kind="primary" icon={Check} disabled={later === lines.length || busy} onClick={() => void save()}>
                  Save
                </Button>
              </div>
            </div>
          )}
        </>
      )}

      {rows && !mayEdit && expected.length > 0 && <Rows label={`Expected from ${year}`} rows={expected} open={open} onOpen={setOpen} />}
      {known.length > 0 && <Rows label={`Already recorded from ${year}`} rows={known} open={open} onOpen={setOpen} onTurnedUp={onTurnedUp} />}
      {older.length > 0 && <Rows label="Other years" rows={older} open={open} onOpen={setOpen} onTurnedUp={onTurnedUp} />}
      {rows && !rows.length && !mayEdit && <p className="hh-muted">No samples from {projects.find((p) => p.id === site.project_id)?.code} here yet.</p>}

      {opened && (
        <SidePanel label={opened.sample_code} onClose={() => setOpen(null)}>
          <Details key={opened.id} sample={opened} others={sorted} onOpen={setOpen} onClose={() => setOpen(null)} />
        </SidePanel>
      )}
      {leaveDialog}
    </div>
  );
}

function pickValues({ deployed_on, deployed_time, retrieved_on, retrieved_time, notes }: Values): Values {
  return { deployed_on, deployed_time, retrieved_on, retrieved_time, notes };
}

/** One sample of the parcel: received, with what its label says, or not received, and why. */
function ParcelLine({
  line: l,
  draft: d,
  place,
  withYear,
  before,
  onChange,
  onRemove,
}: {
  line: Line;
  draft: Draft;
  /** Freezer of the parcel. */
  place: string | null;
  withYear: boolean;
  before?: { quarter: number; day: string; time: string | null };
  onChange: (change: Partial<Draft>) => void;
  onRemove?: () => void;
}) {
  const values = { ...d, kind: l.kind, year: l.year, quarter: l.quarter };
  const here = d.answer === 'received';
  const days = here ? samplingDays(values) : null;
  const problem = here ? doubt(values) : null;
  const status = here ? 'received' : d.answer === 'not_received' ? 'not_received' : (l.row?.status ?? 'sent');
  const answer = (a: NonNullable<Draft['answer']>) => onChange({ answer: d.answer === a ? null : a });
  return (
    <section className="hh-card sb-line-card" data-answer={d.answer ?? undefined} data-tone={d.answer === 'not_received' ? 'coral' : 'green'} aria-label={l.code}>
      <div className="sb-line-card__top">
        <Circle sample={{ status, kind: l.kind, quarter: l.quarter, replicate: l.replicate }} />
        <div className="sb-line-card__name">
          <strong>
            <SamplerPill sampler={l.sampler} /> {longName(l)}
            {withYear && ` · ${l.year}`}
          </strong>
          <span className="hh-meta">
            <Code code={l.code} />
            {!l.row && ' · not expected'}
          </span>
        </div>
        {days !== null && <span className="sb-days">{plural(days, 'day')}</span>}
        <div className="sb-answers" role="group" aria-label={`Is ${l.code} in the parcel?`}>
          <button type="button" data-tone="green" aria-pressed={here} onClick={() => answer('received')}>
            <Check aria-hidden="true" />
            Received
          </button>
          {onRemove ? (
            <button type="button" data-tone="stone" onClick={onRemove}>
              <X aria-hidden="true" />
              Take out
            </button>
          ) : (
            <button type="button" data-tone="coral" aria-pressed={d.answer === 'not_received'} onClick={() => answer('not_received')}>
              <Ban aria-hidden="true" />
              Not received
            </button>
          )}
        </div>
      </div>
      {here && (
        <div className="sb-line-card__values">
          <div className="hh-field">
            <span className="hh-label">Deployed</span>
            <DeployedField sample={values} before={before} onChange={onChange} />
            {before && !d.deployed_on && (
              <button type="button" className="hh-quick" onClick={() => onChange({ deployed_on: before.day, deployed_time: before.time })}>
                Q{before.quarter} retrieved: {shortDay(before.day)}
              </button>
            )}
          </div>
          <div className="hh-field">
            <span className="hh-label">Retrieved</span>
            <RetrievedField sample={values} onChange={onChange} />
          </div>
          <div className="hh-field">
            <span className="hh-label">Freezer</span>
            <FreezerField value={d.place ?? place} onChange={(p) => onChange({ place: p })} />
          </div>
          <input
            className="hh-control sb-values__wide"
            aria-label="Comment"
            placeholder="Comment: jar, disk, weather, what the label says"
            value={d.notes ?? ''}
            onChange={(e) => onChange({ notes: e.target.value })}
          />
        </div>
      )}
      {problem && (
        <p className="sb-warn">
          <TriangleAlert aria-hidden="true" /> {problem}
        </p>
      )}
      {d.answer === 'not_received' && (
        <>
          <Reasons value={d.reason} onChange={(reason) => onChange({ reason })} />
          <input
            className="hh-control"
            aria-label="Comment"
            placeholder="Comment: what the contact said, what is missing"
            value={d.detail}
            onChange={(e) => onChange({ detail: e.target.value })}
          />
        </>
      )}
    </section>
  );
}

function Rows({ label, rows, open, onOpen, onTurnedUp }: { label: string; rows: SampleRow[]; open: string | null; onOpen: (id: string | null) => void; onTurnedUp?: (row: SampleRow) => void }) {
  const { placeName } = useBank();
  return (
    <section className="hh-stack sb-close">
      <h2>{label}</h2>
      <ul className="sb-rows">
        {rows.map((r) => (
          <li key={r.id} className="sb-row" data-open={open === r.id || undefined}>
            <Circle sample={r} />
            <span className="sb-row__text">
              <button type="button" onClick={() => onOpen(open === r.id ? null : r.id)}>
                <Code code={r.sample_code} />
              </button>
              <span className="hh-meta">
                {[r.deployed_on && `${shortDay(r.deployed_on)} to ${r.retrieved_on ? shortDay(r.retrieved_on) : '?'}`, placeName(r.place), r.status_detail, r.notes].filter(Boolean).join(' · ') || 'No dates yet'}
              </span>
            </span>
            <PendingChip pending={r.needs_review || r.event_needs_review} />
            {r.status === 'not_received' && onTurnedUp ? (
              <Button small icon={PackageCheck} onClick={() => onTurnedUp(r)}>
                It came after all
              </Button>
            ) : (
              <span className="sb-row__status">
                <StatusChip status={r.status} />
              </span>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
