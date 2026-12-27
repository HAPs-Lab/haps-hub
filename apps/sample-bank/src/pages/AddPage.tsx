import { useCallback, useMemo, useState } from 'react';
import type { Site } from 'core/data';
import { BackLink, Button, IconButton, Notice, Pick, Segmented, Skeleton, useLoad, useToast } from 'core/ui';
import { Check, Copy, X } from 'core/ui/icons';
import { useActions, useBank } from '../bank';
import { addSamples, fetchYear } from '../data';
import { bankError, onlyNew, patternOf, planSamples, plural, sampleCode, without, type BlankPlan, type YearPlan } from '../logic';
import { samplerTone } from '../looks';
import { goTo } from '../nav';
import { YearStepper } from '../parts';

/**
 * Adds the samples and field blanks of a year: all sites at once, or a single one. A site
 * is ticked or not; the few with more than one of something are listed below.
 */
export function AddPage() {
  const bank = useBank();
  const { projects, sites, samplers, scope, setScope, regionsOf, changed, mayEdit } = bank;
  const toast = useToast();
  const { undoing } = useActions();
  const [projectId, setProjectId] = useState(scope.projectId);
  const [year, setYear] = useState(scope.year);
  const [sampler, setSampler] = useState(scope.sampler || (samplers[0] ?? ''));
  const [quarters, setQuarters] = useState<number[]>([]);
  const [blanks, setBlanks] = useState<BlankPlan>('first');
  const [more, setMore] = useState<YearPlan['more']>({});
  // Null until somebody picks: then the year decides.
  const [picked, setPicked] = useState<ReadonlySet<string> | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [now, before] = await Promise.all([fetchYear(projectId, year), fetchYear(projectId, year - 1)]);
    return { key: `${projectId}|${year}`, now, before };
  }, [projectId, year]);
  const { data, error } = useLoad(load);
  const ready = data?.key === `${projectId}|${year}` ? data : null;

  const list = useMemo(() => sites.filter((s) => s.project_id === projectId), [sites, projectId]);
  // A year that has samples already starts with no site: then usually a few are added.
  const started = !!ready?.now.some((r) => r.sampler === sampler && r.kind !== 'lab_blank');
  const on = picked ?? new Set(started ? [] : list.filter((s) => s.status === 'active').map((s) => s.id));
  const plan: YearPlan = { project_id: projectId, year, sampler, quarters, blanks, sites: list.filter((s) => on.has(s.id)).map((s) => s.id), more };
  const planned = planSamples(plan);
  const fresh = ready ? onlyNew(planned, ready.now) : [];
  const byId = new Map(list.map((s) => [s.id, s]));
  const regions = [
    ...regionsOf(projectId).map((r) => ({ key: r.code, label: r.label, sites: list.filter((s) => s.region === r.code) })),
    { key: '', label: 'Other', sites: list.filter((s) => !regionsOf(projectId).some((r) => r.code === s.region)) },
  ].filter((r) => r.sites.length);
  const special = plan.sites.filter((id) => more[id]);

  function toggle(site: Site) {
    const next = new Set(on);
    if (!next.delete(site.id)) next.add(site.id);
    setPicked(next);
  }
  function asLastYear() {
    if (!ready) return;
    const pattern = patternOf(ready.before);
    setPicked(pattern.sites);
    setMore(pattern.more);
  }
  async function save() {
    setBusy(true);
    setProblem(null);
    try {
      const added = await addSamples(fresh);
      toast({ text: `${plural(added.length, 'sample')} added`, undo: added.length === fresh.length ? () => void undoing({ added })() : undefined });
      setScope({ projectId, year, sampler: '' });
      changed();
      goTo('#/');
    } catch (e) {
      setProblem(bankError(e));
      setBusy(false);
    }
  }

  const summary = !quarters.length
    ? 'Choose the quarters'
    : !plan.sites.length
      ? 'Choose the sites'
      : !fresh.length
        ? 'They exist already. For a second one, use “Sites with more than one”.'
        : `${sampleCode(fresh[0]!, byId.get(fresh[0]!.site_id)!, fresh[0]!.replicate)}${fresh.length > 1 ? ' and so on' : ''}${planned.length > fresh.length ? ` · ${planned.length - fresh.length} exist already and stay as they are` : ''}`;

  if (!mayEdit) return <Notice>You can look at the samples, but not add any.</Notice>;
  return (
    <div className="hh-stack">
      <div className="hh-title">
        <BackLink href="#/" label="Shipments" />
        <h1>Add samples</h1>
      </div>
      {error && <Notice kind="error">{error}</Notice>}
      <section className="hh-card sb-form">
        <Line label="Network">
          <Segmented
            label="Network"
            value={projectId}
            onChange={(id) => {
              setProjectId(id);
              setPicked(null);
              setMore({});
            }}
            options={projects.filter((p) => p.active).map((p) => ({ value: p.id, label: p.code, tone: 'blue' }))}
          />
        </Line>
        <Line label="Sampler">
          <Segmented tinted label="Sampler" value={sampler} onChange={setSampler} options={samplers.map((s) => ({ value: s, label: s, tone: samplerTone(s) }))} />
        </Line>
        <Line label="Year">
          <YearStepper year={year} onChange={setYear} />
        </Line>
        <Line label="Quarters">
          {[1, 2, 3, 4].map((q) => (
            <Pick key={q} on={quarters.includes(q)} onClick={() => setQuarters((now) => (now.includes(q) ? now.filter((x) => x !== q) : [...now, q].sort()))}>
              Q{q}
            </Pick>
          ))}
        </Line>
        <Line label="Field blanks">
          <Segmented
            label="Field blanks"
            value={blanks}
            onChange={setBlanks}
            options={[
              { value: 'first', label: 'First quarter only', tone: 'blue' },
              { value: 'each', label: 'Every quarter', tone: 'blue' },
              { value: 'none', label: 'None', tone: 'blue' },
            ]}
          />
        </Line>
      </section>

      {!ready && !error && <Skeleton rows={3} />}
      {ready && (
        <>
          <section className="hh-card sb-form">
            <div className="hh-row">
              <h2 className="hh-grow">{plural(plan.sites.length, 'site')}</h2>
              <Button small icon={on.size ? X : Check} onClick={() => setPicked(on.size ? new Set() : new Set(list.filter((s) => s.status === 'active').map((s) => s.id)))}>
                {on.size ? 'None' : 'All active'}
              </Button>
              {ready.before.some((r) => r.site_id) && (
                <Button small kind="soft" icon={Copy} onClick={asLastYear}>
                  As in {year - 1}
                </Button>
              )}
            </div>
            {regions.map((r) => (
              <div key={r.key} className="sb-region">
                <h3>{r.label}</h3>
                <div className="sb-chips">
                  {r.sites
                    // Sites that stopped are there only if they are ticked, or have samples this year.
                    .filter((s) => s.status === 'active' || on.has(s.id) || ready.now.some((x) => x.site_id === s.id))
                    .map((s) => (
                      <button key={s.id} type="button" aria-pressed={on.has(s.id)} title={s.name} onClick={() => toggle(s)}>
                        {s.short_code}
                      </button>
                    ))}
                </div>
              </div>
            ))}
          </section>

          {plan.sites.length > 0 && (
            <section className="hh-card sb-form">
              <h2>Sites with more than one</h2>
              {special.map((id) => {
                const n = more[id]!;
                const set = (part: Partial<typeof n>) => setMore({ ...more, [id]: { ...n, ...part } });
                return (
                  <div key={id} className="sb-more-line">
                    <strong>{byId.get(id)?.short_code}</strong>
                    <label>
                      Samples per quarter
                      <Count value={n.samples} from={1} onChange={(samples) => set({ samples })} />
                    </label>
                    {blanks !== 'none' && (
                      <label>
                        Field blanks
                        <Count value={n.blanks} from={0} onChange={(count) => set({ blanks: count })} />
                      </label>
                    )}
                    <IconButton small icon={X} label="Back to one" className="hh-button--bare" onClick={() => setMore(without(more, id))} />
                  </div>
                );
              })}
              <div>
                <select className="hh-control sb-auto" aria-label="Add a site with more than one" value="" onChange={(e) => e.target.value && setMore({ ...more, [e.target.value]: { samples: 2, blanks: 1 } })}>
                  <option value="">+ Site</option>
                  {plan.sites
                    .filter((id) => !more[id])
                    .map((id) => (
                      <option key={id} value={id}>
                        {byId.get(id)?.short_code} {byId.get(id)?.name}
                      </option>
                    ))}
                </select>
              </div>
            </section>
          )}

          <div className="sb-action sb-total">
            {problem && <Notice kind="error">{problem}</Notice>}
            <div className="hh-row">
              <p className="hh-grow">
                <strong>{plural(fresh.length, 'new sample')}</strong>
                <span className="hh-meta">{summary}</span>
              </p>
              <Button kind="primary" icon={Check} disabled={!fresh.length || busy} onClick={() => void save()}>
                Add
              </Button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function Line({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="sb-bar sb-bar--labelled">
      <span className="hh-label">{label}</span>
      {children}
    </div>
  );
}

function Count({ value, from, onChange }: { value: number; from: number; onChange: (n: number) => void }) {
  return (
    <select className="hh-control sb-auto" value={value} onChange={(e) => onChange(Number(e.target.value))}>
      {Array.from({ length: 5 - from }, (_, i) => i + from).map((n) => (
        <option key={n}>{n}</option>
      ))}
    </select>
  );
}
