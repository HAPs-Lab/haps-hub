import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { SampleRow, SampleStatus, Site } from 'core/data';
import { Button, ButtonLink, Chip, Empty, IconBadge, Notice, SidePanel, Skeleton } from 'core/ui';
import { Boxes, Check, ListChecks, PackageCheck, Plus, Search, X } from 'core/ui/icons';
import { ActionBar } from '../ActionForm';
import { useBank, useSamples } from '../bank';
import { Details } from '../Details';
import { fetchYear } from '../data';
import { bySample, cardColumns, cardLayout, hasWords, longName, plural, searchable } from '../logic';
import { samplerTone, STATUS_LOOKS, STATUSES } from '../looks';
import { goTo } from '../nav';
import { ScopeBar, Waiting } from '../parts';
import { afterParcel } from './parcel';

/** Which site a parcel is from: code, name, country or contact. */
function useSiteSearch() {
  const { sites, contactsOf } = useBank();
  const texts = useMemo(
    () => new Map(sites.map((s) => [s.id, searchable([s.site_code, s.name, s.country, ...contactsOf(s.id).map((p) => p.full_name)])])),
    [sites, contactsOf],
  );
  return (site: Site, query: string) => hasWords(query, texts.get(site.id)!);
}

/**
 * Every site of a year with its samples, by region. Typing the code on a parcel and
 * pressing Enter opens the site, where the parcel is entered.
 */
export function ShipmentsPage() {
  const bank = useBank();
  const { scope, sites, samplers, projects, regionsOf, mayEdit, chosen, choose, chooseNone } = bank;
  const { projectId, year, sampler } = scope;
  const load = useCallback(() => fetchYear(projectId, year), [projectId, year]);
  const { rows, error } = useSamples(`${projectId}|${year}`, load);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<SampleStatus | null>(null);
  const [picking, setPicking] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const matches = useSiteSearch();
  const search = useRef<HTMLInputElement>(null);
  const choosing = mayEdit && (picking || chosen.size > 0);

  useEffect(() => {
    // After a parcel comes the next one: ready to type. Not on phones, where the keyboard would cover the page.
    if (afterParcel() && window.matchMedia('(pointer: fine)').matches) search.current?.focus();
  }, []);

  const all = useMemo(() => (rows ?? []).filter((r) => r.kind !== 'lab_blank').sort(bySample(samplers)), [rows, samplers]);
  const here = useMemo(() => samplers.filter((s) => all.some((r) => r.sampler === s)), [all, samplers]);
  const shown = useMemo(() => (sampler ? all.filter((r) => r.sampler === sampler) : all), [all, sampler]);
  const columns = useMemo(() => cardColumns(shown, samplers), [shown, samplers]);
  const layout = useMemo(() => cardLayout(columns), [columns]);
  const bySite = useMemo(() => {
    const map = new Map<string, SampleRow[]>();
    for (const r of shown) map.set(r.site_id!, [...(map.get(r.site_id!) ?? []), r]);
    return map;
  }, [shown]);

  const words = query.trim();
  const counts = STATUSES.map((s) => ({ status: s, n: shown.filter((r) => r.status === s).length })).filter((c) => c.n > 0);
  // A status that is no longer there (all were received) hides nothing.
  const filter = counts.some((c) => c.status === status) ? status : null;
  const cards = sites.filter(
    (s) => s.project_id === projectId && bySite.has(s.id) && (!words || matches(s, words)) && (!filter || bySite.get(s.id)!.some((r) => r.status === filter)),
  );
  const others = words ? sites.filter((s) => (s.project_id !== projectId || !bySite.has(s.id)) && matches(s, words)) : [];
  const regions = regionsOf(projectId);
  const groups = [
    ...regions.map((r) => ({ key: r.code, label: r.label, sites: cards.filter((s) => s.region === r.code) })),
    { key: '', label: 'Other', sites: cards.filter((s) => !regions.some((r) => r.code === s.region)) },
  ].filter((g) => g.sites.length > 0);
  const filtered = filter ? cards.flatMap((s) => bySite.get(s.id)!.filter((r) => r.status === filter)) : [];
  const opened = all.find((r) => r.id === open);

  function openFirst() {
    if (!words) return;
    const exact = (s: Site) => [s.short_code, s.site_code].some((c) => c.toLowerCase() === words.toLowerCase());
    const found = sites.filter((s) => matches(s, words)).sort((a, b) => Number(exact(b)) - Number(exact(a)) || Number(b.project_id === projectId) - Number(a.project_id === projectId));
    if (found[0]) goTo(`#/site/${found[0].id}`);
  }
  function stopChoosing() {
    setPicking(false);
    chooseNone();
  }

  return (
    <div className="hh-stack">
      <div className="hh-title">
        <h1>Shipments</h1>
        {mayEdit && (
          <div className="hh-row">
            {all.length > 0 && (
              <Button
                icon={ListChecks}
                kind={choosing ? 'soft' : 'plain'}
                aria-pressed={choosing}
                onClick={() => {
                  if (choosing) return stopChoosing();
                  setPicking(true);
                  setOpen(null);
                }}
              >
                {choosing ? 'Done choosing' : 'Choose several'}
              </Button>
            )}
            <ButtonLink icon={Plus} href="#/add">
              Add samples
            </ButtonLink>
          </div>
        )}
      </div>

      <div className="sb-find" role="search">
        <IconBadge icon={PackageCheck} />
        <label htmlFor="sb-parcel">{mayEdit ? 'Parcel arrived?' : 'Find a site'}</label>
        <div className="hh-input">
          <Search aria-hidden="true" />
          <input
            ref={search}
            id="sb-parcel"
            className="hh-control"
            type="search"
            autoComplete="off"
            placeholder="Site code, name or contact"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && openFirst()}
          />
        </div>
      </div>
      <ScopeBar samplers={here} />

      {error && <Notice kind="error">{error}</Notice>}
      {!rows && !error && <Skeleton rows={6} label="Loading samples…" />}
      {rows && all.length === 0 && (
        <div className="hh-card">
          <Empty icon={Boxes} tone="blue" title={`No ${projects.find((p) => p.id === projectId)?.code ?? ''} samples in ${year} yet`}>
            {mayEdit && (
              <ButtonLink kind="primary" icon={Plus} href="#/add">
                Add samples
              </ButtonLink>
            )}
          </Empty>
        </div>
      )}
      {counts.length > 0 && (
        <div className="sb-counts" data-n={counts.length} role="group" aria-label="Show only">
          {counts.map(({ status: s, n }) => {
            const { label, tone, icon: Icon } = STATUS_LOOKS[s];
            return (
              <button key={s} type="button" data-tone={tone} aria-pressed={filter === s} data-quiet={(filter && filter !== s) || undefined} onClick={() => setStatus(filter === s ? null : s)}>
                <strong>{n}</strong>
                <span>
                  <Icon aria-hidden="true" />
                  {label}
                </span>
              </button>
            );
          })}
        </div>
      )}
      {(filter || choosing) && rows && (
        <div className="hh-row">
          {filter && mayEdit && (
            <Button
              small
              kind="soft"
              icon={Check}
              onClick={() => {
                setOpen(null);
                setPicking(true);
                choose(filtered, true);
              }}
            >
              Choose all {filtered.length}: {STATUS_LOOKS[filter].label.toLowerCase()}
            </Button>
          )}
          {filter && (
            <Button small icon={X} onClick={() => setStatus(null)}>
              Show everything
            </Button>
          )}
          {choosing && <span className="hh-meta">Press circles, or a site for all its samples.</span>}
        </div>
      )}

      {groups.map((g) => (
        <section key={g.key} className="sb-region" aria-label={g.label}>
          <h2>{g.label}</h2>
          <ul
            className="sb-sites"
            data-above={layout.above || undefined}
            data-above-phone={layout.aboveOnPhone || undefined}
            style={{ '--card': `${layout.width}rem` } as object}
          >
            {g.sites.map((s) => {
              const own = bySite.get(s.id)!;
              return (
                <SiteCard key={s.id} site={s} chosen={choosing && own.every((r) => chosen.has(r.id))} onChoose={choosing ? () => choose(own) : undefined}>
                  {columns.map((c) => (
                    <span key={c.sampler} className="sb-set" data-tone={samplerTone(c.sampler)}>
                      <small>{c.sampler}</small>
                      <span className="sb-dots">
                        {c.places.map((p) => (
                          <Slot
                            key={p}
                            place={p}
                            samples={own.filter((r) => r.sampler === c.sampler && (p === 'FB' ? r.kind === 'field_blank' : r.kind === 'sample' && `Q${r.quarter}` === p))}
                            filter={filter}
                            open={open}
                            chosen={choosing ? chosen : null}
                            onPress={(samples) => {
                              if (choosing) choose(samples);
                              // Of several, the one that waits for somebody comes first.
                              else setOpen(samples.some((r) => r.id === open) ? null : (samples.find((r) => r.needs_review || r.event_needs_review) ?? samples[0]!).id);
                            }}
                          />
                        ))}
                      </span>
                    </span>
                  ))}
                </SiteCard>
              );
            })}
          </ul>
        </section>
      ))}
      {others.length > 0 && rows && (
        <section className="sb-region" aria-label="Other sites">
          <h2>Other sites</h2>
          <ul className="sb-sites">
            {others.slice(0, 12).map((s) => (
              <SiteCard key={s.id} site={s} full>
                <Chip>{s.project_id === projectId ? `Nothing in ${year}` : 'Another network'}</Chip>
              </SiteCard>
            ))}
          </ul>
        </section>
      )}
      {words && rows && !groups.length && !others.length && <Empty title="No such site">New ones are added in Sampling Sites.</Empty>}

      <ActionBar />
      {opened && !choosing && (
        <SidePanel label={opened.sample_code} onClose={() => setOpen(null)}>
          <Details key={opened.id} sample={opened} others={all} onOpen={setOpen} onClose={() => setOpen(null)} />
        </SidePanel>
      )}
    </div>
  );
}

function SiteCard({ site: s, full, chosen, onChoose, children }: { site: Site; /** With the network in the code. */ full?: boolean; chosen?: boolean; /** Chooses its samples instead of opening it. */ onChoose?: () => void; children: React.ReactNode }) {
  const name = (
    <>
      <strong>{full ? s.site_code : s.short_code}</strong>
      <span>{s.name}</span>
    </>
  );
  return (
    <li className="sb-site" data-chosen={chosen || undefined}>
      {onChoose ? (
        <button type="button" className="sb-site__name" aria-pressed={chosen} onClick={onChoose}>
          {name}
        </button>
      ) : (
        <a className="sb-site__name" href={`#/site/${s.id}`}>
          {name}
        </a>
      )}
      <span className="sb-sets">{children}</span>
    </li>
  );
}

/**
 * One place of a card. Several samples share the circle, a slice each, so that every card
 * keeps the same size.
 */
function Slot({
  place,
  samples,
  filter,
  open,
  chosen,
  onPress,
}: {
  place: string;
  samples: SampleRow[];
  filter: SampleStatus | null;
  open: string | null;
  /** Null when circles open instead of being chosen. */
  chosen: ReadonlyMap<string, SampleRow> | null;
  onPress: (samples: SampleRow[]) => void;
}) {
  if (!samples.length) return <span className="sb-dot sb-dot--none" />;
  const [first] = samples;
  const mixed = samples.some((s) => s.status !== first!.status);
  const { icon: Icon, tone } = STATUS_LOOKS[first!.status];
  const n = samples.length;
  const picked = chosen ? samples.filter((s) => chosen.has(s.id)).length : 0;
  const slices = samples.map((s, i) => `var(--sb-${s.status}) ${(i * 100) / n}% ${((i + 1) * 100) / n}%`).join(', ');
  const words = samples.map((s) => `${s.sample_code}: ${STATUS_LOOKS[s.status].label}${s.needs_review ? ', waiting for approval' : ''}`);
  return (
    <button
      type="button"
      className="sb-dot"
      data-tone={tone}
      data-status={mixed ? 'mixed' : first!.status}
      data-dim={(filter && !samples.some((s) => s.status === filter)) || undefined}
      data-open={samples.some((s) => s.id === open) || undefined}
      aria-pressed={chosen ? (picked === n ? true : picked ? 'mixed' : false) : undefined}
      aria-label={words.join('; ')}
      title={words.join('\n')}
      style={mixed ? { background: `conic-gradient(${slices})` } : undefined}
      onClick={() => onPress(samples)}
    >
      {!mixed && <Icon aria-hidden="true" />}
      <span>{place}</span>
      {n > 1 && (
        <span className="sb-dot__letter" title={plural(n, 'sample')}>
          {n}
        </span>
      )}
      {n === 1 && first!.replicate && <span className="sb-dot__letter">{longName(first!).at(-1)}</span>}
      {samples.some((s) => s.needs_review || s.event_needs_review) && <Waiting />}
    </button>
  );
}
