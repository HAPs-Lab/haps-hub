import { useMemo, useState } from 'react';
import { Notice, Skeleton } from 'core/ui';
import { Search } from 'core/ui/icons';
import type { FreeSample } from './data';
import { matches, tileName } from './logic';

const HERE = ['received', 'archived'];

/** The samples in the lab that are in no batch yet, a row per site and a round button per sample. */
export function SamplePicker({
  samples,
  error,
  chosen,
  onToggle,
  what,
}: {
  samples: FreeSample[] | null;
  error: string | null;
  chosen: ReadonlySet<string>;
  onToggle: (sample: FreeSample) => void;
  /** "GAPS PUF 2026" */
  what: string;
}) {
  const [query, setQuery] = useState('');
  const [others, setOthers] = useState(false);
  const elsewhere = samples?.filter((s) => !HERE.includes(s.status)).length ?? 0;

  const rows = useMemo(() => {
    const sites = new Map<string, FreeSample[]>();
    for (const s of samples ?? []) {
      if (!others && !HERE.includes(s.status) && !chosen.has(s.id)) continue;
      if (query.trim() && !matches(query, s.short_code, s.site_name, tileName({ ...s, extraction_date: null })[1])) continue;
      sites.set(s.short_code, [...(sites.get(s.short_code) ?? []), s]);
    }
    return [...sites.values()];
  }, [samples, others, query, chosen]);

  /** What is pressed stays under the finger when the card with the chosen ones grows. */
  function toggle(button: HTMLElement, sample: FreeSample) {
    const y = button.getBoundingClientRect().top;
    onToggle(sample);
    requestAnimationFrame(() => window.scrollBy(0, button.getBoundingClientRect().top - y));
  }

  if (error && !samples) return <Notice kind="error">{error}</Notice>;
  if (!samples) return <Skeleton rows={4} label="Loading samples…" />;
  return (
    <div className="hh-stack">
      <div className="ex-find">
        <div className="hh-input">
          <Search aria-hidden="true" />
          <input className="hh-control" type="search" aria-label="Search samples" placeholder="Site or quarter" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
        {elsewhere > 0 && (
          <button
            type="button"
            className="hh-pick"
            aria-pressed={others}
            title="Not marked as received in the Sample Bank, or extracted by hand"
            onClick={() => setOthers(!others)}
          >
            <span className="hh-text">Not in the lab: {elsewhere}</span>
          </button>
        )}
      </div>
      <ul className="hh-plain ex-sites">
        {rows.map((list) => (
          <li key={list[0]!.short_code}>
            <span className="ex-site">
              <strong>{list[0]!.short_code}</strong>
              <small>{list[0]!.site_name}</small>
            </span>
            {list.map((s) => (
              <button
                key={s.id}
                type="button"
                className="ex-dot"
                data-status={HERE.includes(s.status) ? undefined : s.status}
                aria-pressed={chosen.has(s.id)}
                aria-label={s.sample_code}
                title={s.sample_code}
                onClick={(e) => toggle(e.currentTarget, s)}
              >
                {tileName({ ...s, extraction_date: null })[1]}
              </button>
            ))}
          </li>
        ))}
      </ul>
      {!rows.length && (
        <p className="hh-muted">{query.trim() ? 'Nothing matches.' : elsewhere ? `No ${what} samples in the lab without a batch.` : `There are no ${what} samples without a batch in the Sample Bank.`}</p>
      )}
    </div>
  );
}
