import type { AuditEntry } from './models';
import type { Step } from './extraction';
import { isStandardSource, type CurveLevel, type Recipe } from './standards';
import { supabase } from './supabase';

/** Columns that hold the internal key of another record, and what to call that record. */
const LINKS: Record<string, { table: string; name: string }> = {
  person_id: { table: 'people', name: 'full_name' },
  lead_person_id: { table: 'people', name: 'full_name' },
  site_id: { table: 'sites', name: 'site_code' },
  project_id: { table: 'projects', name: 'code' },
  prepared_by: { table: 'people', name: 'full_name' },
  sample_id: { table: 'samples', name: 'sample_code' },
  batch_id: { table: 'extraction_batches', name: 'batch_code' },
  procedure_id: { table: 'procedures', name: 'title' },
  item_id: { table: 'batch_samples', name: 'sample_code' },
  // These two are inside recipes and curves.
  chemical_id: { table: 'chemicals', name: 'name' },
  standard_id: { table: 'standards', name: 'code' },
};

/**
 * Names of linked records, by their internal key; solvents by "solvent:" and their code,
 * steps of a batch by "step:", the batch and the step.
 */
export type LinkedNames = Record<string, string>;

/** Internal keys mentioned in these changes, by the table they point to. */
export function linkedKeys(entries: Pick<AuditEntry, 'old_values' | 'new_values'>[]): Map<string, Set<string>> {
  const keys = new Map<string, Set<string>>();
  const add = (table: string, key: string) => keys.set(table, (keys.get(table) ?? new Set()).add(key));
  for (const values of entries.flatMap((e) => [e.old_values, e.new_values])) {
    for (const [column, { table }] of Object.entries(LINKS)) {
      const key = values?.[column];
      if (typeof key === 'string') add(table, key);
    }
    for (const source of (values?.recipe as Recipe | null | undefined)?.sources ?? []) {
      if (isStandardSource(source)) add('standards', source.standard_id);
      else source.chemicals.forEach((c) => add('chemicals', c.chemical_id));
    }
    for (const level of (values?.levels as CurveLevel[] | null | undefined) ?? []) {
      level.sources.forEach((s) => add('standards', s.standard_id));
    }
  }
  return keys;
}

/** Codes of the solvents in recipes and curves. */
export function solventCodes(entries: Pick<AuditEntry, 'old_values' | 'new_values'>[]): string[] {
  const codes = entries.flatMap((e) => [e.old_values, e.new_values]).flatMap((values) => {
    const recipe = values?.recipe as Recipe | null | undefined;
    const levels = (values?.levels as CurveLevel[] | null | undefined) ?? [];
    return [...(recipe?.solvents ?? []), ...levels.flatMap((l) => l.solvents)].map((s) => s.solvent);
  });
  return [...new Set(codes)];
}

/** Batches of the boxes among these changes, whose steps have names. */
function entriesOfSteps(entries: Pick<AuditEntry, 'old_values' | 'new_values'>[]): string[] {
  const values = entries.map((e) => e.new_values ?? e.old_values).filter((v) => v?.step_id && v.batch_id);
  return [...new Set(values.map((v) => String(v!.batch_id)))].slice(0, 100);
}

/**
 * The names of every record these changes point to, so that people read "Example City"
 * instead of an internal key. A name that cannot be read is simply missing.
 */
export async function fetchLinkedNames(entries: Pick<AuditEntry, 'old_values' | 'new_values'>[]): Promise<LinkedNames> {
  const names: LinkedNames = {};
  const queries = [...linkedKeys(entries)].flatMap(([table, keys]) => {
    const name = Object.values(LINKS).find((l) => l.table === table)!.name;
    const all = [...keys];
    // In parts, so that the address of the request never gets too long.
    return Array.from({ length: Math.ceil(all.length / 100) }, async (_, i) => {
      const { data } = await supabase.from(table).select(`id, ${name}`).in('id', all.slice(i * 100, (i + 1) * 100));
      for (const row of (data ?? []) as unknown as Record<string, string>[]) names[row.id!] = row[name]!;
    });
  });
  const solvents = solventCodes(entries);
  if (solvents.length) {
    queries.push(
      (async () => {
        const { data } = await supabase.from('vocab').select('code, label').eq('list', 'solvent').in('code', solvents);
        for (const v of (data ?? []) as { code: string; label: string }[]) names[`solvent:${v.code}`] = v.label;
      })(),
    );
  }
  const batches = entriesOfSteps(entries);
  if (batches.length) {
    queries.push(
      (async () => {
        const { data } = await supabase.from('extraction_batches').select('id, steps').in('id', batches);
        for (const b of (data ?? []) as { id: string; steps: Step[] }[]) for (const s of b.steps) names[`step:${b.id}:${s.id}`] = s.name;
      })(),
    );
  }
  await Promise.all(queries);
  return names;
}
