import { useMemo, useState } from 'react';
import { useAuth } from 'core/auth';
import { canEdit } from 'core/data';
import { Notice } from 'core/ui';
import { usePeople, usePersonKinds } from '../hooks';
import { byName, matchesSearch } from '../logic';

type StatusFilter = 'active' | 'left' | 'all';
type LoginFilter = 'any' | 'with' | 'without';

export function PeopleListPage() {
  const { access } = useAuth();
  const { data, error } = usePeople();
  const kinds = usePersonKinds();
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState('');
  const [status, setStatus] = useState<StatusFilter>('active');
  const [login, setLogin] = useState<LoginFilter>('any');

  const people = data?.people;
  const shown = useMemo(
    () =>
      (people ?? [])
        .filter((p) => matchesSearch(p, query))
        .filter((p) => !kind || p.kind === kind)
        .filter((p) => (status === 'all' ? true : status === 'active' ? p.active : !p.active))
        .filter((p) => (login === 'any' ? true : login === 'with' ? !!p.user_id : !p.user_id))
        .sort(byName),
    [people, query, kind, status, login],
  );

  return (
    <div className="hh-stack">
      <div className="hh-row pp-heading">
        <div>
          <h1>People</h1>
          <p className="hh-muted">
            Lab members, students, visitors, site contacts and partners, with or without a login.
          </p>
        </div>
        {canEdit(access, 'people') && (
          <a className="hh-button hh-button--primary" href="#/new">
            Add a person
          </a>
        )}
      </div>

      <div className="hh-card pp-filters" role="search">
        <div className="hh-field pp-filters__search">
          <label htmlFor="pp-search">Search</label>
          <input
            id="pp-search"
            type="search"
            placeholder="Name, initials, email, organisation or phone"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <div className="hh-field">
          <label htmlFor="pp-kind">Kind</label>
          <select id="pp-kind" value={kind} onChange={(e) => setKind(e.target.value)}>
            <option value="">All kinds</option>
            {kinds.entries.map((k) => (
              <option key={k.code} value={k.code}>
                {k.label}
              </option>
            ))}
          </select>
        </div>
        <div className="hh-field">
          <label htmlFor="pp-status">Status</label>
          <select id="pp-status" value={status} onChange={(e) => setStatus(e.target.value as StatusFilter)}>
            <option value="active">Active</option>
            <option value="left">Left</option>
            <option value="all">Everyone</option>
          </select>
        </div>
        <div className="hh-field">
          <label htmlFor="pp-login">Login</label>
          <select id="pp-login" value={login} onChange={(e) => setLogin(e.target.value as LoginFilter)}>
            <option value="any">With or without</option>
            <option value="with">Has a login</option>
            <option value="without">No login</option>
          </select>
        </div>
      </div>

      {error && <Notice kind="error">{error}</Notice>}
      {!data && !error && <p className="hh-muted">Loading people…</p>}
      {people && (
        <>
          <p className="hh-small hh-muted" aria-live="polite">
            Showing {shown.length} of {people.length} {people.length === 1 ? 'person' : 'people'}.
          </p>
          <div className="hh-table-wrap">
            <table className="hh-table">
              <thead>
                <tr>
                  <th scope="col">Name</th>
                  <th scope="col">Initials</th>
                  <th scope="col">Kind</th>
                  <th scope="col">Organisation</th>
                  <th scope="col">Email</th>
                  <th scope="col">Login</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <a href={`#/person/${p.id}`}>{p.full_name}</a>{' '}
                      {p.id === data.adminId && <span className="hh-chip">Admin</span>}{' '}
                      {!p.active && <span className="hh-chip">Left</span>}
                    </td>
                    <td className="hh-mono">{p.initials ?? ''}</td>
                    <td>{kinds.label(p.kind)}</td>
                    <td>{p.affiliation ?? ''}</td>
                    <td>{p.email ?? ''}</td>
                    <td>{p.user_id ? 'Has a login' : <span className="hh-muted">No login</span>}</td>
                  </tr>
                ))}
                {shown.length === 0 && (
                  <tr>
                    <td colSpan={6} className="hh-muted">
                      Nobody matches. Try fewer words or change the filters.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
