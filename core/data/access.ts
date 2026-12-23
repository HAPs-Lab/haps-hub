import type { Access, AppRole } from './models';

/**
 * Role checks for screens. They only decide what to show: the database enforces
 * the same rules with row-level security, so hiding a button is never the only guard.
 */
export function roleIn(access: Access | null, app: string): AppRole | 'admin' | null {
  if (!access?.person) return null;
  if (access.is_admin) return 'admin';
  return access.roles.find((r) => r.app === app)?.role ?? null;
}

export function canView(access: Access | null, app: string): boolean {
  return roleIn(access, app) !== null;
}

/** May add and edit. A contributor's changes wait for approval. */
export function canEdit(access: Access | null, app: string): boolean {
  const role = roleIn(access, app);
  return role === 'contributor' || role === 'editor' || role === 'admin';
}

/** May approve, deny and restore; their own changes need no approval. */
export function canReview(access: Access | null, app: string): boolean {
  const role = roleIn(access, app);
  return role === 'editor' || role === 'admin';
}

/** The apps whose changes this person may approve; 'all' for the admin. */
export function reviewableApps(access: Access | null): 'all' | string[] {
  if (!access?.person) return [];
  if (access.is_admin) return 'all';
  return access.roles.filter((r) => r.role === 'editor').map((r) => r.app);
}

export function hasAnyAccess(access: Access | null): boolean {
  return !!access?.person && (access.is_admin || access.roles.length > 0);
}
