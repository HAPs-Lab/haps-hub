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

export function canEdit(access: Access | null, app: string): boolean {
  const role = roleIn(access, app);
  return role === 'editor' || role === 'admin';
}

export function hasAnyAccess(access: Access | null): boolean {
  return !!access?.person && (access.is_admin || access.roles.length > 0);
}
