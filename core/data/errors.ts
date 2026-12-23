interface DbError {
  code?: string;
  message?: string;
  details?: string | null;
}

/** App-specific wording by database error code; return undefined to use the general text. */
export type ErrorRules = Record<string, (where: string) => string | undefined>;

/** Turns a database error into a sentence for lab members. */
export function friendlyError(error: unknown, rules: ErrorRules = {}): string {
  const e = (error ?? {}) as DbError;
  const msg = e.message ?? String(error);
  const special = e.code ? rules[e.code]?.(`${msg} ${e.details ?? ''}`) : undefined;
  if (special) return special;
  switch (e.code) {
    case 'PGRST202':
      return 'The database has not been updated for this version of the app yet. The update is applied when its pull request is merged.';
    case '23505':
      return 'This would create a duplicate.';
    case '23503':
      return 'Other records point to this one, so it cannot be deleted.';
    case '42501':
      // Messages raised by the database's own rules are already plain sentences.
      return /permission denied|row-level security/i.test(msg) ? 'You do not have permission to do that.' : msg;
    default:
      return /failed to fetch|networkerror/i.test(msg)
        ? 'Could not reach the database. Check your connection and try again.'
        : msg;
  }
}
