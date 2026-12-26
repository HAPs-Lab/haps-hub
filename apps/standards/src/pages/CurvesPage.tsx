import { useLayoutEffect, useMemo, useState } from 'react';
import { useAuth } from 'core/auth';
import { canEdit, formatAmount, type CalibrationCurve } from 'core/data';
import { Button, Chip, Dialog, Empty, IconBadge, IconButton, List, Notice, PendingChip, Skeleton } from 'core/ui';
import { Calculator, ChartSpline, Download, Pencil, Plus, Search } from 'core/ui/icons';
import { curveStrips, nativeLevels } from '../curve';
import { exportCurves } from '../exportCurves';
import { useRegister, type Register } from '../hooks';
import { find, formatDay, type Searchable } from '../logic';
import { goTo } from '../nav';
import { FirstFew } from '../parts';
import { KindLink } from './StandardsPage';

/** What the list looked like last, so that coming back from a curve finds it the same. */
let lastQuery = '';
let lastScroll = 0;

/** What a curve can be searched by: its own words, its standards and what is in them. */
function words(curve: CalibrationCurve, register: Register): Searchable {
  const ids = [...new Set(curve.levels.flatMap((l) => l.sources.map((s) => s.standard_id)))];
  const inside = ids.map((id) => register.words(register.standard(id)!));
  return {
    own: [curve.name, curve.prepared_on, curve.notes],
    chemicals: inside.flatMap((s) => [s.own, ...s.chemicals]),
  };
}

export function CurvesPage() {
  const { access } = useAuth();
  const { data, error } = useRegister();
  const [query, setQuery] = useState(lastQuery);
  const [adding, setAdding] = useState(false);
  const mayEdit = canEdit(access, 'standards');
  const ready = !!data;

  useLayoutEffect(() => {
    if (!ready) return;
    window.scrollTo(0, lastScroll);
    return () => {
      lastScroll = window.scrollY;
    };
  }, [ready]);

  const shown = useMemo(() => data && find(query, data.curves, (c) => words(c, data)), [data, query]);
  const total = data?.curves.length ?? 0;

  return (
    <div className="hh-stack">
      <div className="hh-title">
        <h1>Curves</h1>
        {!!shown && total > 0 && <Chip>{shown.length === total ? total : `${shown.length} of ${total}`}</Chip>}
        <div className="hh-row">
          {data && !!shown?.length && <IconButton icon={Download} label="Export these curves" onClick={() => exportCurves(shown, data)} />}
          {mayEdit && (
            <Button kind="primary" icon={Plus} onClick={() => setAdding(true)}>
              Add
            </Button>
          )}
        </div>
      </div>

      {error && <Notice kind="error">{error}</Notice>}
      {!data && !error && <Skeleton label="Loading curves…" />}
      {data && total === 0 && (
        <Empty icon={ChartSpline} tone="pink" title="No calibration curves yet">
          {mayEdit && (
            <Button kind="soft" icon={Plus} onClick={() => setAdding(true)}>
              Add a curve
            </Button>
          )}
        </Empty>
      )}
      {data && shown && total > 0 && (
        <>
          <div className="hh-input" role="search">
            <Search aria-hidden="true" />
            <input
              className="hh-control"
              type="search"
              aria-label="Search curves"
              placeholder="Name, standard or chemical"
              value={query}
              onChange={(e) => {
                lastQuery = e.target.value;
                setQuery(e.target.value);
              }}
              onKeyDown={(e) => e.key === 'Enter' && query.trim() && shown[0] && goTo(`#/curve/${shown[0].id}`)}
            />
          </div>
          <p className="hh-visually-hidden" aria-live="polite">
            {shown.length} of {total} shown
          </p>
          {shown.length === 0 && <Empty title="No curve matches" />}
          <CurveCards label="Curves" curves={shown} register={data} count={40} />
        </>
      )}

      <Dialog open={adding} onClose={() => setAdding(false)} title="Add a curve" icon={ChartSpline}>
        <div className="sd-kinds">
          <KindLink href="#/new-curve/existing" icon={Pencil} tone="pink" title="Add existing curve" text="Enter what went into each vial" />
          <KindLink href="#/new-curve/calculate" icon={Calculator} tone="blue" title="Calculate new curve" text="From the concentrations you want" />
        </div>
      </Dialog>
    </div>
  );
}

/** Cards of curves, each with the native concentration of its levels. */
export function CurveCards({ label, curves, register, count }: { label: string; curves: CalibrationCurve[]; register: Register; count: number }) {
  return (
    <div className="sd-cards">
      <FirstFew items={curves} count={count}>
        {(few) => (
          <List grid label={label}>
            {few.map((c) => {
              const natives = curveStrips(c, register)
                .filter((s) => s.role === 'native')
                .flatMap((s) => s.cells.flatMap((x) => (x ? [register.codeOf(x.standardId, x.vial)] : [])));
              const maker = register.people.find((p) => p.id === c.prepared_by)?.full_name;
              return (
                <li key={c.id} className="hh-item hh-item--link">
                  <IconBadge icon={ChartSpline} look="soft" />
                  <span className="hh-item__text">
                    <span className="hh-item__title sd-curvename">
                      <a href={`#/curve/${c.id}`}>{c.name}</a> <PendingChip pending={c.needs_review} />
                    </span>
                    <span className="sd-levels" data-tone="teal">
                      {nativeLevels(c, register).map((m, i) => (
                        <span key={i}>{m ? formatAmount(m.value, 4) : '?'}</span>
                      ))}
                      <span className="hh-meta">pg/µL</span>
                    </span>
                    <span className="hh-meta">{[c.prepared_on ? formatDay(c.prepared_on) : 'No date', [...new Set(natives)].join(', '), maker].filter(Boolean).join(' · ')}</span>
                  </span>
                </li>
              );
            })}
          </List>
        )}
      </FirstFew>
    </div>
  );
}
