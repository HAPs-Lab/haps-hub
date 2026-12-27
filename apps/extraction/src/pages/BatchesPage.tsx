import { useState } from 'react';
import { ButtonLink, Empty, Notice, PendingChip, Skeleton, useLoad } from 'core/ui';
import { shortDay } from 'core/data';
import { ChevronRight, Plus, Search, TestTubes } from 'core/ui/icons';
import { useLab, useSheets } from '../context';
import { samplerTone } from '../looks';
import { fetchFinished } from '../data';
import { batchTitle, countText, matches, shortName } from '../logic';
import { SamplerPill, Strip } from '../parts';

export function BatchesPage() {
  const { state, mayEdit, network, procedure } = useLab();
  const sheetOf = useSheets();
  const [query, setQuery] = useState('');
  const { data: finished, error } = useLoad(fetchFinished);
  const open = [...state.batches.values()].filter((b) => !b.finished_on).map(sheetOf);
  const title = (id: string) => procedure(id)?.title ?? '';
  const shownOpen = open.filter(
    ({ batch: b, items }) => !query.trim() || matches(query, b.batch_code, title(b.procedure_id), ...items.map((i) => `${i.sample_code} ${i.site_name ?? ''}`)),
  );
  const shownDone = finished?.filter((b) => !query.trim() || matches(query, b.batch_code, title(b.procedure_id), ...b.items.map((i) => `${i.sample_code} ${i.site_name ?? ''}`)));

  return (
    <div className="hh-stack">
      <div className="hh-title">
        <h1>Batches</h1>
        {mayEdit && (
          <ButtonLink kind="primary" icon={Plus} href="#/new">
            New batch
          </ButtonLink>
        )}
      </div>

      {open.length ? (
        <ul className="hh-plain ex-cards">
          {shownOpen.map((sheet) => {
            const { batch: b, items } = sheet;
            const next = sheet.next;
            const filled = next ? sheet.filled(next).length : 0;
            return (
              <li key={b.id}>
                <a className="ex-card" href={`#/batch/${b.id}`} title={items.map(shortName).join(', ')}>
                  <span className="ex-card__top">
                    <strong>{batchTitle(b, network(b.project_id))}</strong>
                    <SamplerPill sampler={b.sampler} />
                    <PendingChip pending={b.needs_review} />
                    <small>since {shortDay(b.started_on)}</small>
                  </span>
                  <small>
                    {title(b.procedure_id)} · {countText(items)}
                  </small>
                  <Strip sheet={sheet} />
                  <span className="ex-card__now">
                    {next ? (
                      <>
                        <small>Day {next.day}</small>
                        <strong>{next.name}</strong>
                        <small>
                          {filled} of {items.length}
                        </small>
                      </>
                    ) : (
                      <strong>All steps done</strong>
                    )}
                  </span>
                </a>
              </li>
            );
          })}
        </ul>
      ) : (
        <Empty icon={TestTubes} tone="violet" title="Nothing on the bench">
          {mayEdit && <p className="hh-muted">Start a batch when you take samples out of the freezer.</p>}
        </Empty>
      )}

      {(!!finished?.length || !!open.length) && (
        <div className="hh-row">
          <h2 className="hh-grow">Finished</h2>
          <div className="hh-input ex-search">
            <Search aria-hidden="true" />
            <input className="hh-control" type="search" aria-label="Search batches" placeholder="Site, year, batch" value={query} onChange={(e) => setQuery(e.target.value)} />
          </div>
        </div>
      )}
      {shownDone ? (
        <ul className="hh-plain ex-bars">
          {shownDone.map((b) => (
            <li key={b.id}>
              <a className="ex-bar" href={`#/batch/${b.id}`}>
                <span className="ex-count" data-tone={samplerTone(b.sampler)}>
                  {b.items.length}
                </span>
                <span className="hh-grow">
                  <strong>{b.batch_code}</strong>
                  <small>
                    {title(b.procedure_id)} · {countText(b.items)}
                  </small>
                </span>
                <PendingChip pending={b.needs_review} />
                <ChevronRight aria-hidden="true" />
              </a>
            </li>
          ))}
          {!shownDone.length && <li className="hh-muted">{finished!.length ? 'Nothing matches.' : open.length ? 'None yet.' : ''}</li>}
        </ul>
      ) : !state.online ? (
        <p className="hh-muted">Finished batches need a connection.</p>
      ) : error ? (
        <Notice kind="error">{error}</Notice>
      ) : (
        <Skeleton rows={2} label="Loading finished batches…" />
      )}
    </div>
  );
}
