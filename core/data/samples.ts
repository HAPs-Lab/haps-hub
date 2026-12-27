/** Row shapes of the Sample Bank (see docs/data-dictionary.md); the Extraction Tracker uses them too. */
import type { StandardColumns } from './models';

export type SampleKind = 'sample' | 'field_blank' | 'lab_blank';

export interface Sample extends StandardColumns {
  project_id: string;
  kind: SampleKind;
  /** Empty only for lab blanks. */
  site_id: string | null;
  year: number;
  quarter: number | null;
  /** Only for lab blanks. */
  extraction_date: string | null;
  sampler: string;
  replicate: string | null;
  /** Built by the database (GAPS_AF04_Q1_2021_PUF). */
  sample_code: string;
  deployed_on: string | null;
  deployed_time: string | null;
  retrieved_on: string | null;
  retrieved_time: string | null;
  notes: string | null;
  needs_review: boolean;
}

/** What can happen to a sample. */
export type SampleEventKind = 'sent' | 'received' | 'not_received' | 'moved' | 'portion_taken' | 'extracted' | 'shipped' | 'archived';

/** The last event that changes the status; "planned" when nothing happened yet. */
export type SampleStatus = 'planned' | Exclude<SampleEventKind, 'moved' | 'portion_taken'>;

/** A sample with what follows from its events (the view sample_status). */
export interface SampleRow extends Sample {
  status: SampleStatus;
  status_on: string | null;
  status_reason: string | null;
  status_detail: string | null;
  received_event_id: string | null;
  received_on: string | null;
  place: string | null;
  event_needs_review: boolean;
}

export interface SampleEvent extends StandardColumns {
  sample_id: string;
  /** Order in which events were recorded. */
  seq: number;
  event: SampleEventKind;
  happened_on: string | null;
  person_id: string | null;
  place: string | null;
  reason: string | null;
  detail: string | null;
  /** Only for extracted: the extraction batch that recorded it. */
  batch_id: string | null;
  /** Taken back, because it was recorded by mistake. */
  removed: boolean;
  needs_review: boolean;
}

export const SAMPLE_EVENT_LABELS: Record<SampleEventKind, string> = {
  sent: 'Sent to the site',
  received: 'Received',
  not_received: 'Not received',
  moved: 'Moved',
  portion_taken: 'Portion taken',
  extracted: 'Extracted',
  shipped: 'Shipped out',
  archived: 'Archived',
};
