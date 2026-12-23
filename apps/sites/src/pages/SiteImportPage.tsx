import { useCallback } from 'react';
import { ImportPage, type ImportRow } from 'core/import';
import { Notice, Skeleton } from 'core/ui';
import { createSites, fetchLists, fetchProjects, fetchSites, type SiteDraft } from '../data';
import { useLoad } from '../hooks';
import { checkSites, SITE_FIELDS } from '../importing';
import { SITE_RULES } from '../logic';
import { loadZoneLookup } from '../place';

/** Admin only: adds the sites of a spreadsheet after a preview. */
export function SiteImportPage() {
  const load = useCallback(async () => {
    const [sites, projects, lists, lookup] = await Promise.all([fetchSites(), fetchProjects(), fetchLists(), loadZoneLookup()]);
    return { sites, projects, lists, lookup };
  }, []);
  const { data, error, reload } = useLoad(load);

  const check = useCallback(
    (rows: ImportRow[], choices: Record<number, string>) => (data ? checkSites(rows, choices, data) : []),
    [data],
  );
  const save = useCallback(
    async (drafts: SiteDraft[]) => {
      await createSites(drafts);
      reload();
    },
    [reload],
  );

  if (error && !data) return <Notice kind="error">{error}</Notice>;
  if (!data) return <Skeleton rows={2} />;
  return (
    <ImportPage
      title="Import sites"
      things={['site', 'sites']}
      fields={SITE_FIELDS}
      check={check}
      save={save}
      rules={SITE_RULES}
    />
  );
}
