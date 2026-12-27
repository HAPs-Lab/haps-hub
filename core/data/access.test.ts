import { describe, expect, it } from 'vitest';
import { canEdit, canView, hasAnyAccess, roleIn } from './access';
import type { Access } from './models';

const person = { id: 'p1', full_name: 'Test Person', initials: 'TP', affiliation: null, email: null, phone: null };

describe('role checks', () => {
  it('gives nothing to someone not set up', () => {
    expect(canView(null, 'people')).toBe(false);
    expect(canView({ person: null, is_admin: false, roles: [] }, 'people')).toBe(false);
  });

  it('treats the admin as editor everywhere', () => {
    const admin: Access = { person, is_admin: true, roles: [] };
    expect(roleIn(admin, 'sites')).toBe('admin');
    expect(canEdit(admin, 'sample-bank')).toBe(true);
    expect(hasAnyAccess(admin)).toBe(true);
  });

  it('keeps roles per app', () => {
    const viewer: Access = { person, is_admin: false, roles: [{ app: 'sites', role: 'viewer' }] };
    expect(canView(viewer, 'sites')).toBe(true);
    expect(canEdit(viewer, 'sites')).toBe(false);
    expect(canView(viewer, 'people')).toBe(false);
  });

  it('reports no access when signed in without roles', () => {
    expect(hasAnyAccess({ person, is_admin: false, roles: [] })).toBe(false);
  });
});
