import { useCallback, useState, type FormEvent } from 'react';
import { useAuth } from 'core/auth';
import type { Person } from 'core/data';
import { Notice } from 'core/ui';
import { fetchAdminHistory, fetchLogins, handOverAdmin, setPersonLogin, useLoad, type LoginRow } from '../data';
import { usePeople } from '../hooks';
import { byName, friendlyError } from '../logic';
import { goTo } from '../nav';

const RUNBOOK = 'https://github.com/HAPs-Lab/haps-hub/blob/main/docs/runbooks/add-user.md';

/** Admin only: every login, and handing the admin role to someone else. */
export function AdminPage() {
  const people = usePeople();
  const logins = useLoad(fetchLogins);

  if (people.error) return <Notice kind="error">{people.error}</Notice>;
  if (!people.data) return <p className="hh-muted">Loading…</p>;

  const reloadAll = () => {
    people.reload();
    logins.reload();
  };

  return (
    <div className="hh-stack">
      <div>
        <h1>Logins and admin</h1>
        <p className="hh-muted">Only you, as the HAPs Hub admin, can see this page.</p>
      </div>
      <LoginsSection
        logins={logins.data}
        error={logins.error}
        people={people.data.people}
        onChange={reloadAll}
      />
      {people.data.adminRowId && (
        <HandOverSection
          adminRowId={people.data.adminRowId}
          adminId={people.data.adminId}
          people={people.data.people}
          onChange={reloadAll}
        />
      )}
    </div>
  );
}

function LoginsSection({
  logins,
  error,
  people,
  onChange,
}: {
  logins: LoginRow[] | null;
  error: string | null;
  people: Person[];
  onChange: () => void;
}) {
  const unlinkedPeople = people.filter((p) => !p.user_id && p.active).sort(byName);
  return (
    <section className="hh-card hh-stack">
      <h2>Logins</h2>
      <p className="hh-small hh-muted">
        Logins are created by hand in the Supabase dashboard (
        <a href={RUNBOOK} target="_blank" rel="noreferrer">
          Add a user guide
        </a>
        ). A new login is linked automatically to the person with the same email, or a new person is created for
        it. Link the rest here, then give roles on the person&rsquo;s page.
      </p>
      {error && <Notice kind="error">{error}</Notice>}
      {!logins && !error && <p className="hh-muted">Loading logins…</p>}
      {logins && (
        <div className="hh-table-wrap">
          <table className="hh-table">
            <thead>
              <tr>
                <th scope="col">Sign-in email</th>
                <th scope="col">Created</th>
                <th scope="col">Last signed in</th>
                <th scope="col">Person</th>
              </tr>
            </thead>
            <tbody>
              {logins.map((l) => (
                <tr key={l.user_id}>
                  <td>{l.email}</td>
                  <td>{new Date(l.created_at).toLocaleDateString()}</td>
                  <td>{l.last_sign_in_at ? new Date(l.last_sign_in_at).toLocaleString() : <span className="hh-muted">Never</span>}</td>
                  <td>
                    {l.person_id ? (
                      <a href={`#/person/${l.person_id}`}>{l.person_name}</a>
                    ) : (
                      <LinkLogin login={l} candidates={unlinkedPeople} onChange={onChange} />
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function LinkLogin({ login, candidates, onChange }: { login: LoginRow; candidates: Person[]; onChange: () => void }) {
  const [pick, setPick] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function link() {
    setBusy(true);
    setError(null);
    try {
      await setPersonLogin(pick, login.user_id);
      onChange();
    } catch (e) {
      setError(friendlyError(e));
      setBusy(false);
    }
  }

  if (candidates.length === 0) return <span className="hh-muted">Not linked (everyone active already has a login)</span>;
  return (
    <div className="hh-stack" style={{ gap: 'var(--space-2)' }}>
      <div className="hh-row">
        <select aria-label={`Person for ${login.email}`} value={pick} onChange={(e) => setPick(e.target.value)}>
          <option value="">Not linked: choose a person…</option>
          {candidates.map((p) => (
            <option key={p.id} value={p.id}>
              {p.full_name}
              {p.email ? ` (${p.email})` : ''}
            </option>
          ))}
        </select>
        <button className="hh-button" disabled={!pick || busy} onClick={() => void link()}>
          Link
        </button>
      </div>
      {error && <Notice kind="error">{error}</Notice>}
    </div>
  );
}

function HandOverSection({
  adminRowId,
  adminId,
  people,
  onChange,
}: {
  adminRowId: string;
  adminId: string | null;
  people: Person[];
  onChange: () => void;
}) {
  const { refreshAccess } = useAuth();
  const candidates = people.filter((p) => p.active && p.user_id && p.id !== adminId).sort(byName);
  const [pick, setPick] = useState('');
  const [confirmName, setConfirmName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const chosen = candidates.find((p) => p.id === pick);
  const admin = people.find((p) => p.id === adminId);
  const confirmed = !!chosen && confirmName.trim() === chosen.full_name;

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!chosen || !confirmed) return;
    setBusy(true);
    setError(null);
    try {
      await handOverAdmin(adminRowId, chosen.id);
      onChange();
      await refreshAccess();
      goTo('#/');
    } catch (err) {
      setError(friendlyError(err));
      setBusy(false);
    }
  }

  return (
    <section className="hh-card hh-stack">
      <h2>Hand over the admin role</h2>
      <p>
        The HAPs Hub has one admin{admin ? `: currently ${admin.full_name}` : ''}. Handing over gives the new admin
        full control of every app, lists, roles and logins, and <strong>you stop being admin straight away</strong>.
        Only the new admin can give it back. Before handing over, give yourself the roles you will need afterwards on your own person page. Plan the hand-over of the lab&rsquo;s Supabase and GitHub accounts
        at the same time (see the hand-over guide).
      </p>
      {candidates.length === 0 ? (
        <Notice>Nobody else can take over yet: the new admin must be an active person with a login.</Notice>
      ) : (
        <form className="hh-stack" onSubmit={onSubmit}>
          <div className="hh-field">
            <label htmlFor="pp-new-admin">New admin</label>
            <select
              id="pp-new-admin"
              value={pick}
              onChange={(e) => {
                setPick(e.target.value);
                setConfirmName('');
              }}
            >
              <option value="">Choose a person…</option>
              {candidates.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.full_name}
                </option>
              ))}
            </select>
            <span className="hh-field__hint">Only active people with a login can be chosen.</span>
          </div>
          {chosen && (
            <div className="hh-field">
              <label htmlFor="pp-confirm-admin">Type {chosen.full_name} to confirm</label>
              <input
                id="pp-confirm-admin"
                autoComplete="off"
                value={confirmName}
                onChange={(e) => setConfirmName(e.target.value)}
              />
            </div>
          )}
          {error && <Notice kind="error">{error}</Notice>}
          <div>
            <button className="hh-button hh-button--danger" type="submit" disabled={!confirmed || busy}>
              {busy ? 'Handing over…' : 'Hand over the admin role'}
            </button>
          </div>
        </form>
      )}
      <h3>Past hand-overs</h3>
      <AdminHistory adminRowId={adminRowId} people={people} />
    </section>
  );
}

function AdminHistory({ adminRowId, people }: { adminRowId: string; people: Person[] }) {
  const load = useCallback(() => fetchAdminHistory(adminRowId), [adminRowId]);
  const { data, error } = useLoad(load);
  const name = (id: unknown) => people.find((p) => p.id === id)?.full_name ?? 'someone no longer listed';
  if (error) return <Notice kind="error">{error}</Notice>;
  if (!data) return <p className="hh-muted">Loading…</p>;
  const changes = data.filter((e) => e.action === 'update' || e.action === 'insert');
  if (changes.length === 0) return <p className="hh-muted">No hand-overs recorded yet.</p>;
  return (
    <ol className="hh-history">
      {changes.map((e) => (
        <li key={e.id} className="hh-history__item">
          <strong>
            {e.action === 'insert'
              ? `${name(e.new_values?.person_id)} became the first admin`
              : `${name(e.old_values?.person_id)} handed the admin role to ${name(e.new_values?.person_id)}`}
          </strong>{' '}
          <span className="hh-muted hh-small">{new Date(e.changed_at).toLocaleString()}</span>
        </li>
      ))}
    </ol>
  );
}
