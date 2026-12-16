import { useCallback, useState } from 'react';
import { useAuth } from 'core/auth';
import { canEdit, type AppRole, type Person } from 'core/data';
import { HistoryPanel, Notice } from 'core/ui';
import {
  deletePerson,
  fetchApps,
  fetchLogins,
  fetchRoleHistory,
  fetchRoles,
  setPersonLogin,
  setRole,
  useLoad,
} from '../data';
import { usePeople, usePersonKinds } from '../hooks';
import { friendlyError, roleApps } from '../logic';
import { goTo } from '../nav';

export function PersonPage({ personId }: { personId: string }) {
  const { access } = useAuth();
  const { data, error, reload } = usePeople();
  const kinds = usePersonKinds();
  const [actionError, setActionError] = useState<string | null>(null);

  if (error) return <Notice kind="error">{error}</Notice>;
  if (!data) return <p className="hh-muted">Loading…</p>;
  const person = data.people.find((p) => p.id === personId);
  if (!person) {
    return (
      <Notice kind="error">
        This person was not found. <a href="#/">Back to the list</a>.
      </Notice>
    );
  }

  const isAdmin = !!access?.is_admin;
  const isAdminRecord = person.id === data.adminId;
  const mayEdit = canEdit(access, 'people') && (!isAdminRecord || isAdmin);
  const byId = new Map(data.people.map((p) => [p.id, p.full_name]));

  async function onDelete() {
    if (
      !window.confirm(
        `Delete ${person!.full_name}? Only do this for an entry made by mistake. ` +
          'People who have left should be marked as left instead, so their history stays.',
      )
    )
      return;
    try {
      await deletePerson(person!.id);
      goTo('#/');
    } catch (e) {
      setActionError(friendlyError(e));
    }
  }

  return (
    <div className="hh-stack">
      <div>
        <p className="hh-small">
          <a href="#/">← Back to the list</a>
        </p>
        <div className="hh-row">
          <h1 style={{ margin: 0 }}>{person.full_name}</h1>
          {person.initials && <span className="hh-chip hh-mono">{person.initials}</span>}
          {isAdminRecord && <span className="hh-chip">HAPs Hub admin</span>}
          {!person.active && <span className="hh-chip">Left</span>}
        </div>
      </div>

      <section className="hh-card hh-stack">
        <dl className="pp-details">
          <Detail label="Kind" value={kinds.label(person.kind)} />
          <Detail label="Initials" value={person.initials} mono />
          <Detail label="Email" value={person.email} />
          <Detail label="Phone" value={person.phone} />
          <Detail label="Organisation" value={person.affiliation} />
          <Detail label="Status" value={person.active ? 'Active' : 'Left'} />
          <Detail label="Login" value={person.user_id ? 'Has a login' : 'No login'} />
          <Detail label="Notes" value={person.notes} wide />
        </dl>
        <p className="hh-small hh-muted">
          Added {new Date(person.created_at).toLocaleDateString()}
          {person.created_by && byId.get(person.created_by) ? ` by ${byId.get(person.created_by)}` : ''}. Last
          changed {new Date(person.updated_at).toLocaleString()}
          {person.updated_by && byId.get(person.updated_by) ? ` by ${byId.get(person.updated_by)}` : ''}.
        </p>
        {actionError && <Notice kind="error">{actionError}</Notice>}
        <div className="hh-row">
          {mayEdit && (
            <a className="hh-button hh-button--primary" href={`#/person/${person.id}/edit`}>
              Edit
            </a>
          )}
          {isAdmin && !isAdminRecord && (
            <button className="hh-button hh-button--danger" onClick={() => void onDelete()}>
              Delete (entry made by mistake)
            </button>
          )}
        </div>
      </section>

      <RolesSection person={person} isAdminRecord={isAdminRecord} />

      {isAdmin && <LoginSection person={person} isAdminRecord={isAdminRecord} onChange={reload} />}

      <section className="hh-card hh-stack">
        <h2>History</h2>
        <HistoryPanel table="people" recordId={person.id} />
        <h3>Role changes</h3>
        <RoleHistory personId={person.id} />
      </section>
    </div>
  );
}

function Detail({ label, value, mono, wide }: { label: string; value: string | null; mono?: boolean; wide?: boolean }) {
  return (
    <div className={wide ? 'pp-details__wide' : undefined}>
      <dt>{label}</dt>
      <dd className={mono ? 'hh-mono' : undefined}>{value || <span className="hh-muted">(empty)</span>}</dd>
    </div>
  );
}

const ROLE_LABEL: Record<AppRole | 'none', string> = { none: 'No access', viewer: 'Viewer', editor: 'Editor' };

/** The person's role in each app; the admin changes them here. */
function RolesSection({ person, isAdminRecord }: { person: Person; isAdminRecord: boolean }) {
  const { access, refreshAccess } = useAuth();
  const isAdmin = !!access?.is_admin;
  const load = useCallback(async () => {
    const [apps, roles] = await Promise.all([fetchApps(), fetchRoles(person.id)]);
    return { apps: roleApps(apps), roles };
  }, [person.id]);
  const { data, error, reload } = useLoad(load);
  const [saving, setSaving] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  async function change(app: string, role: AppRole | 'none') {
    setSaving(app);
    setSaveError(null);
    try {
      await setRole(person.id, app, role);
      reload();
      if (person.id === access?.person?.id) await refreshAccess();
    } catch (e) {
      setSaveError(friendlyError(e));
    } finally {
      setSaving(null);
    }
  }

  return (
    <section className="hh-card hh-stack">
      <h2>Access to apps</h2>
      {isAdminRecord && (
        <Notice>
          As the HAPs Hub admin, {person.full_name} can see and edit everything in every app. The roles below only
          apply after a hand-over of the admin role.
        </Notice>
      )}
        <>
          <p className="hh-small hh-muted">
            Viewers can see, search and export an app&rsquo;s data. Editors can also add and edit it.
            {isAdmin ? ' Changes save as soon as you pick a new role.' : ' Only the admin can change roles.'}
          </p>
          {!person.user_id && (
            <Notice>
              {person.full_name} has no login, so these roles only take effect once the admin creates one.
            </Notice>
          )}
          {!person.active && <Notice>{person.full_name} is marked as left, so these roles have no effect.</Notice>}
          {error && <Notice kind="error">{error}</Notice>}
          {saveError && <Notice kind="error">{saveError}</Notice>}
          {data && (
            <div className="hh-table-wrap">
              <table className="hh-table">
                <thead>
                  <tr>
                    <th scope="col">App</th>
                    <th scope="col">Role</th>
                  </tr>
                </thead>
                <tbody>
                  {data.apps.map((app) => {
                    const role = data.roles.find((r) => r.app === app.key)?.role ?? 'none';
                    return (
                      <tr key={app.key}>
                        <td>
                          {app.name} {app.status === 'planned' && <span className="hh-chip">Coming soon</span>}
                        </td>
                        <td>
                          {isAdmin ? (
                            <select
                              aria-label={`Role in ${app.name}`}
                              value={role}
                              disabled={saving === app.key}
                              onChange={(e) => void change(app.key, e.target.value as AppRole | 'none')}
                            >
                              <option value="none">{ROLE_LABEL.none}</option>
                              <option value="viewer">{ROLE_LABEL.viewer}</option>
                              <option value="editor">{ROLE_LABEL.editor}</option>
                            </select>
                          ) : role === 'none' ? (
                            <span className="hh-muted">{ROLE_LABEL.none}</span>
                          ) : (
                            ROLE_LABEL[role]
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </>
    </section>
  );
}

/** Admin only: which login belongs to this person; link or unlink it. */
function LoginSection({
  person,
  isAdminRecord,
  onChange,
}: {
  person: Person;
  isAdminRecord: boolean;
  onChange: () => void;
}) {
  const { data: logins, error, reload } = useLoad(fetchLogins);
  const [pick, setPick] = useState('');
  const [busy, setBusy] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const mine = logins?.find((l) => l.user_id === person.user_id);
  const free = (logins ?? []).filter((l) => !l.person_id);

  async function save(userId: string | null) {
    setBusy(true);
    setSaveError(null);
    try {
      await setPersonLogin(person.id, userId);
      setPick('');
      reload();
      onChange();
    } catch (e) {
      setSaveError(friendlyError(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="hh-card hh-stack">
      <h2>Login</h2>
      {error && <Notice kind="error">{error}</Notice>}
      {saveError && <Notice kind="error">{saveError}</Notice>}
      {!logins && !error && <p className="hh-muted">Loading logins…</p>}
      {logins && person.user_id && (
        <>
          <p>
            Signs in as <strong>{mine?.email ?? 'an unknown login'}</strong>.{' '}
            {mine?.last_sign_in_at
              ? `Last signed in ${new Date(mine.last_sign_in_at).toLocaleString()}.`
              : 'Has never signed in.'}
          </p>
          {isAdminRecord ? (
            <p className="hh-small hh-muted">
              The admin&rsquo;s login cannot be unlinked. Hand over the admin role first.
            </p>
          ) : (
            <div>
              <button
                className="hh-button hh-button--danger"
                disabled={busy}
                onClick={() => {
                  if (
                    window.confirm(
                      `Unlink this login from ${person.full_name}? They will no longer see any data when they sign in, until the login is linked again.`,
                    )
                  )
                    void save(null);
                }}
              >
                Unlink login
              </button>
            </div>
          )}
        </>
      )}
      {logins && !person.user_id && (
        <>
          <p className="hh-small hh-muted">
            To give {person.full_name} a login, create it in the Supabase dashboard (see the &ldquo;Add a user&rdquo;
            guide). A login with the same email as this person is linked automatically. Otherwise, link it here.
          </p>
          {free.length === 0 ? (
            <p className="hh-muted">Every login is already linked to someone.</p>
          ) : (
            <div className="hh-row">
              <div className="hh-field">
                <label htmlFor="pp-link-login">Unlinked logins</label>
                <select id="pp-link-login" value={pick} onChange={(e) => setPick(e.target.value)}>
                  <option value="">Choose a login…</option>
                  {free.map((l) => (
                    <option key={l.user_id} value={l.user_id}>
                      {l.email}
                    </option>
                  ))}
                </select>
              </div>
              <button
                className="hh-button hh-button--primary pp-align-end"
                disabled={!pick || busy}
                onClick={() => void save(pick)}
              >
                Link login
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}

/** Role changes for one person, in plain words. */
function RoleHistory({ personId }: { personId: string }) {
  const load = useCallback(() => fetchRoleHistory(personId), [personId]);
  const { data, error } = useLoad(load);
  if (error) return <Notice kind="error">{error}</Notice>;
  if (!data) return <p className="hh-muted">Loading…</p>;
  if (data.length === 0) return <p className="hh-muted">No role changes recorded yet.</p>;
  return (
    <ol className="hh-history">
      {data.map((e) => {
        const before = e.old_values as { app?: string; role?: string } | null;
        const after = e.new_values as { app?: string; role?: string } | null;
        const app = after?.app ?? before?.app ?? '?';
        const text =
          e.action === 'insert'
            ? `Given ${after?.role} in ${app}`
            : e.action === 'delete'
              ? `Removed ${before?.role} role in ${app}`
              : `Changed from ${before?.role} to ${after?.role} in ${app}`;
        return (
          <li key={e.id} className="hh-history__item">
            <strong>{text}</strong>{' '}
            <span className="hh-muted hh-small">
              by {e.changed_by_person?.full_name ?? 'System'}, {new Date(e.changed_at).toLocaleString()}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
