/**
 * Every database call of the GAPS Calendar app. Row-level security in the database
 * decides what each person may read or change; these functions only ask.
 */
import {
  fetchAll,
  firstSaved,
  supabase,
  updateRecord,
  type CalendarEntry,
  type CalendarNote,
  type Project,
  type VocabEntry,
} from 'core/data';
import type { YearDraft } from './importing';
import type { EntryChange, EntryDraft } from './logic';

export interface CalendarData {
  /** Active networks, oldest first. */
  projects: Project[];
  samplers: VocabEntry[];
  statuses: VocabEntry[];
  entries: CalendarEntry[];
  notes: CalendarNote[];
}

/** In the shared list of samplers, but not used in the calendar for now. */
const NOT_IN_CALENDAR = ['PDMS'];

function check<T>(result: { data: T | null; error: unknown }): T {
  if (result.error) throw result.error;
  return result.data as T;
}

export async function fetchCalendar(): Promise<CalendarData> {
  const [projects, lists, entries, notes] = await Promise.all([
    supabase.from('projects').select('*').eq('kind', 'network').eq('active', true).order('start_year').order('code'),
    supabase
      .from('vocab')
      .select('*')
      .in('list', ['sampler_media', 'calendar_status'])
      .eq('active', true)
      .order('sort_order')
      .order('code'),
    fetchAll<CalendarEntry>((from, to) =>
      supabase.from('calendar_entries').select('*').order('year').order('quarter').order('id').range(from, to),
    ),
    fetchAll<CalendarNote>((from, to) => supabase.from('calendar_notes').select('*').order('year').order('id').range(from, to)),
  ]);
  const vocab = check(lists) as VocabEntry[];
  return {
    projects: check(projects) as Project[],
    samplers: vocab.filter((v) => v.list === 'sampler_media' && !NOT_IN_CALENDAR.includes(v.code)),
    statuses: vocab.filter((v) => v.list === 'calendar_status'),
    entries,
    notes,
  };
}

export async function createEntry(draft: EntryDraft): Promise<CalendarEntry> {
  return firstSaved(await supabase.from('calendar_entries').insert(draft).select()) as CalendarEntry;
}

/** `loaded` is what the person saw: only real changes are saved, never over someone else's. */
export async function updateEntry(loaded: CalendarEntry, change: EntryChange): Promise<CalendarEntry> {
  return updateRecord<CalendarEntry>('calendar_entries', loaded, change);
}

export async function createNote(draft: Pick<CalendarNote, 'project_id' | 'year' | 'note'>): Promise<CalendarNote> {
  return firstSaved(await supabase.from('calendar_notes').insert(draft).select()) as CalendarNote;
}

export async function updateNote(loaded: CalendarNote, note: string | null): Promise<CalendarNote> {
  return updateRecord<CalendarNote>('calendar_notes', loaded, { note });
}

/** All of them in one go: either everything is added or nothing. */
export async function importYears(drafts: YearDraft[]): Promise<void> {
  const { error } = await supabase.rpc('import_calendar', {
    p_entries: drafts.flatMap((d) => d.entries),
    p_notes: drafts.flatMap((d) => d.note ?? []),
  });
  if (error) throw error;
}
