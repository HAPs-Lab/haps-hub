import { useCallback } from 'react';
import { ImportPage, type ImportRow } from 'core/import';
import { Notice, Skeleton, useLoad } from 'core/ui';
import { fetchCalendar, importYears } from './data';
import { CALENDAR_FIELDS, checkCalendar, type YearDraft } from './importing';
import { CALENDAR_RULES } from './logic';

/** Admin only: adds the years of a spreadsheet after a preview. */
export function CalendarImportPage() {
  const { data, error, reload } = useLoad(fetchCalendar, CALENDAR_RULES);

  const check = useCallback(
    (rows: ImportRow[]) =>
      data
        ? checkCalendar(rows, {
            ...data,
            samplers: data.samplers.map((s) => s.code),
            statuses: data.statuses.map((s) => s.code),
            today: new Date(),
          })
        : [],
    [data],
  );
  const save = useCallback(
    async (drafts: YearDraft[]) => {
      await importYears(drafts);
      reload();
    },
    [reload],
  );

  if (error && !data) return <Notice kind="error">{error}</Notice>;
  if (!data) return <Skeleton rows={2} />;
  return (
    <ImportPage
      title="Import years"
      things={['network year', 'network years']}
      fields={CALENDAR_FIELDS}
      check={check}
      save={save}
      rules={CALENDAR_RULES}
    />
  );
}
