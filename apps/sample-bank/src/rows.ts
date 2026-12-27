import { downloadCsv, today, type SampleRow } from 'core/data';
import type { Bank } from './bank';
import { KIND_LABELS, searchable, toSheet } from './logic';
import { STATUS_LOOKS } from './looks';

/** Everything someone could remember each sample by, by its key. */
export function searchTexts(rows: SampleRow[], { site, placeName, reasonName, contactsOf }: Bank): Map<string, string> {
  const textOf = (r: SampleRow) => {
    const s = site(r.site_id);
    return searchable([
      r.sample_code, s?.name, s?.country, KIND_LABELS[r.kind], STATUS_LOOKS[r.status].label, r.status_detail, reasonName(r.status_reason), r.notes, placeName(r.place),
      ...(s ? contactsOf(s.id).map((p) => p.full_name) : []),
    ]);
  };
  return new Map(rows.map((r) => [r.id, textOf(r)]));
}

export function exportSamples(rows: SampleRow[], bank: Bank, name: string) {
  downloadCsv(`${name}_${today()}.csv`, toSheet(rows, bank.site, (s) => STATUS_LOOKS[s].label, bank.reasonName));
}
