import { useCallback, useState } from 'react';
import type { SampleRow } from 'core/data';
import { BackLink, Notice, Skeleton } from 'core/ui';
import { useBank, useSamples } from '../bank';
import { Details } from '../Details';
import { fetchEvent, fetchOfSite, fetchSample } from '../data';
import { goTo } from '../nav';

/** One sample on a page of its own: where links from the Review page lead. */
export function SamplePage({ sampleId, eventId }: { sampleId?: string; eventId?: string }) {
  const { site } = useBank();
  const [gone, setGone] = useState(false);
  const load = useCallback(async (): Promise<SampleRow[]> => {
    const id = sampleId ?? (await fetchEvent(eventId!))?.sample_id;
    const sample = id ? await fetchSample(id) : null;
    if (!sample) return [];
    const around = sample.site_id ? await fetchOfSite(sample.site_id) : [];
    return [sample, ...around.filter((r) => r.id !== sample.id)];
  }, [sampleId, eventId]);
  const { rows, error } = useSamples(sampleId ?? eventId ?? '', load);

  if (error && !rows) return <Notice kind="error">{error}</Notice>;
  if (!rows) return <Skeleton rows={3} label="Loading the sample…" />;
  const sample = rows[0];
  if (!sample || gone) {
    return (
      <Notice kind={gone ? 'info' : 'error'}>
        {gone ? 'This sample is no longer here.' : 'This sample was not found.'} <a href="#/samples">See all samples</a>.
      </Notice>
    );
  }

  return (
    <div className="hh-stack">
      <div className="hh-title">
        <BackLink href="#/samples" label="All samples" />
        <h1>{site(sample.site_id)?.name ?? 'Lab blank'}</h1>
      </div>
      <section className="hh-card sb-alone">
        <Details key={sample.id} sample={sample} others={rows} onOpen={(id) => goTo(`#/sample/${id}`)} onGone={() => setGone(true)} />
      </section>
    </div>
  );
}
