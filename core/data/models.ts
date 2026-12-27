/** Row shapes of the Foundation tables (see docs/data-dictionary.md). */

/**
 * viewer: see and export. contributor: also add and edit, waiting for approval.
 * editor: add and edit without review, and approve or deny.
 */
export type AppRole = 'viewer' | 'contributor' | 'editor';
export type ReviewStatus = 'not_needed' | 'needs_review' | 'approved' | 'rolled_back';
export type AuditAction = 'insert' | 'update' | 'delete';

export interface StandardColumns {
  id: string;
  created_at: string;
  created_by: string | null;
  updated_at: string;
  updated_by: string | null;
}

/** What every member may know about a person. */
export interface Person extends StandardColumns {
  full_name: string;
  initials: string | null;
  kind: string;
  affiliation: string | null;
  active: boolean;
  needs_review: boolean;
}

/** From people_details(), only for those who may see them. */
export interface PersonDetails {
  id: string;
  email: string | null;
  phone: string | null;
  /** Only for People editors and the admin, like has_login. */
  notes: string | null;
  has_login: boolean | null;
}

export interface HubApp extends StandardColumns {
  key: string;
  name: string;
  description: string | null;
  path: string | null;
  external_url: string | null;
  status: 'planned' | 'live' | 'retired';
  is_public: boolean;
  sort_order: number;
}

export interface Project extends StandardColumns {
  code: string;
  name: string;
  kind: 'network' | 'project';
  start_year: number | null;
  lead_person_id: string | null;
  description: string | null;
  active: boolean;
  needs_review: boolean;
}

export interface Site extends StandardColumns {
  project_id: string;
  region: string | null;
  number: number | null;
  /** Within the project (AF04). Built from region and number when both are given. */
  short_code: string;
  /** The main code (GAPS_AF04), built by the database. */
  site_code: string;
  code_gmp: string | null;
  name: string;
  name_gmp: string | null;
  country: string;
  iso2: string | null;
  iso3: string | null;
  latitude: number | null;
  longitude: number | null;
  altitude_m: number | null;
  site_type: string | null;
  status: string;
  time_zone: string | null;
  notes: string | null;
  needs_review: boolean;
}

export interface SiteContact extends StandardColumns {
  site_id: string;
  person_id: string;
  started_on: string | null;
  ended_on: string | null;
  notes: string | null;
  needs_review: boolean;
}

export interface CalendarEntry extends StandardColumns {
  project_id: string;
  year: number;
  /** Quarter of deployment, 1 to 4. */
  quarter: number;
  /** Last quarter the sample covers; 4 with quarter 1 is a whole-year sample. */
  last_quarter: number;
  sampler: string;
  archive: boolean;
  status: string;
  /** Taken off the calendar. Records are kept, so that this can be reviewed and undone. */
  removed: boolean;
  needs_review: boolean;
}

export interface CalendarNote extends StandardColumns {
  project_id: string;
  year: number;
  note: string | null;
  needs_review: boolean;
}

export interface VocabEntry extends StandardColumns {
  list: string;
  code: string;
  label: string;
  description: string | null;
  sort_order: number;
  project_id: string | null;
  active: boolean;
}

export interface AuditEntry {
  id: number;
  app: string | null;
  table_name: string;
  record_id: string;
  action: AuditAction;
  old_values: Record<string, unknown> | null;
  new_values: Record<string, unknown> | null;
  changed_columns: string[] | null;
  changed_by: string | null;
  changed_at: string;
  review_status: ReviewStatus;
  reviewed_by: string | null;
  reviewed_at: string | null;
  review_note: string | null;
  changed_by_person?: { full_name: string; initials: string | null } | null;
}

/** What the signed-in person may do, as returned by the my_access() function. */
export interface Access {
  person: (Pick<Person, 'id' | 'full_name' | 'initials' | 'affiliation'> & Pick<PersonDetails, 'email' | 'phone'>) | null;
  is_admin: boolean;
  roles: { app: string; role: AppRole }[];
}
