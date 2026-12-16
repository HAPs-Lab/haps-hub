import { useCallback, useMemo, useState } from 'react';
import { useAuth } from 'core/auth';
import { Notice } from 'core/ui';
import { fetchApps, fetchRoles, useLoad } from '../data';
import { usePeople } from '../hooks';
import { byName, roleApps } from '../logic';

/** Overview: who can open which app. Roles are changed on each person's page. */
export function AccessPage() {
  const { access } = useAuth();
  const people = usePeople();
  const load = useCallback(async () => {
    const [apps, roles] = await Promise.all([fetchApps(), fetchRoles()]);
    return { apps: roleApps(apps), roles };
  }, []);
  const grid = useLoad(load);
  const [showLeft, setShowLeft] = useState(false);

  const rows = useMemo(() => {
    if (!people.data || !grid.data) return [];
    const withRoles = new Set(grid.data.roles.map((r) => r.person_id));
    return people.data.people
      .filter((p) => p.user_id || withRoles.has(p.id))
      .filter((p) => showLeft || p.active)
      .sort(byName);
  }, [people.data, grid.data, showLeft]);

  const error = people.error ?? grid.error;

  return (
    <div className="hh-stack">
      <div>
        <h1>Access</h1>
        <p className="hh-muted">
          Who can open which app: <strong>E</strong> editor, <strong>V</strong> viewer, blank for no access.
          Everyone with a login is listed. {access?.is_admin ? 'Open a person to change their roles.' : ''}
        </p>
      </div>
      <label className="pp-check">
        <input type="checkbox" checked={showLeft} onChange={(e) => setShowLeft(e.target.checked)} />
        Include people marked as left
      </label>
      {error && <Notice kind="error">{error}</Notice>}
      {!error && (!people.data || !grid.data) && <p className="hh-muted">Loading…</p>}
      {people.data && grid.data && (
        <div className="hh-table-wrap">
          <table className="hh-table pp-access">
            <thead>
              <tr>
                <th scope="col">Person</th>
                {grid.data.apps.map((a) => (
                  <th key={a.key} scope="col" title={a.status === 'planned' ? 'Coming soon' : undefined}>
                    {a.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((p) => {
                const isAdmin = p.id === people.data!.adminId;
                return (
                  <tr key={p.id}>
                    <th scope="row">
                      <a href={`#/person/${p.id}`}>{p.full_name}</a>{' '}
                      {!p.user_id && <span className="hh-chip">No login</span>}{' '}
                      {!p.active && <span className="hh-chip">Left</span>}
                    </th>
                    {isAdmin ? (
                      <td colSpan={grid.data!.apps.length} className="hh-muted">
                        HAPs Hub admin: everything in every app
                      </td>
                    ) : (
                      grid.data!.apps.map((a) => {
                        const role = grid.data!.roles.find((r) => r.person_id === p.id && r.app === a.key)?.role;
                        return (
                          <td key={a.key} className="pp-access__cell">
                            {role === 'editor' ? (
                              <abbr title="Editor">E</abbr>
                            ) : role === 'viewer' ? (
                              <abbr title="Viewer">V</abbr>
                            ) : (
                              <span className="hh-visually-hidden">No access</span>
                            )}
                          </td>
                        );
                      })
                    )}
                  </tr>
                );
              })}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={grid.data.apps.length + 1} className="hh-muted">
                    Nobody has a login yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
