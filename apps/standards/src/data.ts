/**
 * Every database call of the Standards app. Row-level security in the database decides
 * what each person may read or change; these functions only ask.
 */
import { fetchAll, firstSaved, supabase, updateRecord, type CalibrationCurve, type Chemical, type Person, type Standard, type VocabEntry } from 'core/data';

type Kept = 'id' | 'needs_review' | 'created_at' | 'created_by' | 'updated_at' | 'updated_by';
/** Fields of a standard that people fill in. The code counts only without a number. */
export type StandardFields = Omit<Standard, Kept>;
export type ChemicalFields = Omit<Chemical, Kept>;
export type CurveFields = Omit<CalibrationCurve, Kept>;

export async function fetchStandards(): Promise<Standard[]> {
  return fetchAll<Standard>((from, to) => supabase.from('standards').select('*').order('id').range(from, to));
}

export async function fetchChemicals(): Promise<Chemical[]> {
  return fetchAll<Chemical>((from, to) => supabase.from('chemicals').select('*').order('name').order('id').range(from, to));
}

export async function fetchCurves(): Promise<CalibrationCurve[]> {
  return fetchAll<CalibrationCurve>((from, to) => supabase.from('calibration_curves').select('*').order('id').range(from, to));
}

export async function fetchPeople(): Promise<Person[]> {
  return fetchAll<Person>((from, to) => supabase.from('people').select('*').order('full_name').order('id').range(from, to));
}

/** Solvents and uses, in the order of the lists. */
export async function fetchLists(): Promise<VocabEntry[]> {
  const { data, error } = await supabase
    .from('vocab')
    .select('*')
    .in('list', ['solvent', 'standard_role'])
    .order('sort_order')
    .order('code');
  if (error) throw error;
  return data as VocabEntry[];
}

export async function createStandard(fields: StandardFields): Promise<Standard> {
  return firstSaved(await supabase.from('standards').insert(fields).select()) as Standard;
}

/** `loaded` is the record the form started from: only real changes are saved, never over someone else's. */
export async function updateStandard(loaded: Standard, fields: Partial<StandardFields>): Promise<Standard> {
  return updateRecord<Standard>('standards', loaded, fields);
}

/** Admin only: for standards added by mistake. Refused if a recipe or a curve uses it. */
export async function deleteStandard(id: string): Promise<void> {
  firstSaved(await supabase.from('standards').delete().eq('id', id).select('id'));
}

/** All of them or none. */
export async function createChemicals(all: ChemicalFields[]): Promise<Chemical[]> {
  const result = await supabase.from('chemicals').insert(all).select();
  firstSaved(result);
  return result.data as Chemical[];
}

export async function updateChemical(loaded: Chemical, fields: ChemicalFields): Promise<Chemical> {
  return updateRecord<Chemical>('chemicals', loaded, fields);
}

/** Admin only: for chemicals added by mistake. Refused if a recipe uses it. */
export async function deleteChemical(id: string): Promise<void> {
  firstSaved(await supabase.from('chemicals').delete().eq('id', id).select('id'));
}

export async function createCurve(fields: CurveFields): Promise<CalibrationCurve> {
  return firstSaved(await supabase.from('calibration_curves').insert(fields).select()) as CalibrationCurve;
}

export async function updateCurve(loaded: CalibrationCurve, fields: CurveFields): Promise<CalibrationCurve> {
  return updateRecord<CalibrationCurve>('calibration_curves', loaded, fields);
}

/** Admin only: for curves added by mistake. */
export async function deleteCurve(id: string): Promise<void> {
  firstSaved(await supabase.from('calibration_curves').delete().eq('id', id).select('id'));
}
