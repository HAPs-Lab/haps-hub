import { useCallback } from 'react';
import { useLoad } from 'core/ui';
import { fetchFreeSamples, type FreeSample } from './data';

/** Rows of the picker in the order they get their numbers: by site, quarter, blank first. */
const inOrder = (a: FreeSample, b: FreeSample) =>
  a.short_code.localeCompare(b.short_code) || (a.quarter ?? 0) - (b.quarter ?? 0) || a.kind.localeCompare(b.kind) || (a.replicate ?? '').localeCompare(b.replicate ?? '');

export function useFreeSamples(projectId: string, year: number, sampler: string) {
  const key = `${projectId}/${year}/${sampler}`;
  const load = useCallback(async () => ({ key, samples: sampler ? (await fetchFreeSamples(projectId, year, sampler)).sort(inOrder) : [] }), [key, projectId, year, sampler]);
  const { data, error, reload } = useLoad(load);
  // Never the samples of another year under this one.
  return { samples: data?.key === key ? data.samples : null, error, reload };
}
