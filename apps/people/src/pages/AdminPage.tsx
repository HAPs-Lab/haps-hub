import { useCallback, useState, type FormEvent } from 'react';
import { useAuth } from 'core/auth';
import type { Person, PersonWithDetails } from 'core/data';
import {
  Avatar,
  Button,
  ButtonLink,
  Dialog,
  Disclosure,
  IconBadge,
  List,
  ListItem,
  Log,
  LogItem,
  Notice,
  Skeleton,
  When,
} from 'core/ui';
import { ArrowUpRight, Crown, History, KeyRound, Link2 } from 'core/ui/icons';
import { fetchAdminHistory, fetchLogins, handOverAdmin, setPersonLogin, type LoginRow } from '../data';
import { kindLook, useLoad, usePeople, usePersonKinds } from '../hooks';
import { byName, peopleError } from '../logic';
import { goTo } from '../nav';

const RUNBOOKS = 'https://github.com/HAPs-Lab/haps-hub/blob/main/docs/runbooks';

/** Admin only: every login, and handing the admin role to someone else. */
export function AdminPage() {
  const people = usePeople();
  const logins = useLoad(fetchLogins);
  const kinds = usePersonKinds();
  const [linking, setLinking] = useState<LoginRow | null>(null);
  const [handingOver, setHandingOver] = useState(false);

  if (people.error && !people.data) return <Notice kind="error">{people.error}</Notice>;
  if (!people.data) return <Skeleton />;

  const { people: everyone, adminId, adminRowId } = people.data;
  const admin = everyone.find((p) => p.id === adminId);
  const reloadAll = () => {
    people.reload();
    logins.reload();
  };

  return (
    <div className="hh-stack">
      <div className="hh-title">
        <h1>Logins</h1>
        <ButtonLink icon={ArrowUpRight} href={`${RUNBOOKS}/add-user.md`} newTab>
          How to add one
        </ButtonLink>
      </div>
      {logins.error && <Notice kind="error">{logins.error}</Notice>}
      {!logins.data && !logins.error && <Skeleton rows={2} />}
      <List label="Logins">
        {logins.data?.map((l) => {
          const person = everyone.find((p) => p.id === l.person_id);
          return (
            <ListItem
              key={l.user_id}
              href={person ? `#/person/${person.id}` : undefined}
              lead={
                person ? (
                  <Avatar name={person.full_name} initials={person.initials} tone={kindLook(person.kind).tone} />
                ) : (
                  <IconBadge icon={KeyRound} tone="stone" look="soft" />
                )
              }
              title={person?.full_name ?? l.email}
              // The kind decides what they see, so it can be checked for everybody here.
              meta={person ? `${kinds.label(person.kind)} · ${l.email}` : 'Not linked to anyone'}
              trail={
                person ? (
                  <span className="hh-meta">{l.last_sign_in_at ? <When date={l.last_sign_in_at} /> : 'Never here'}</span>
                ) : (
                  <Button small kind="primary" icon={Link2} onClick={() => setLinking(l)}>
                    Link
                  </Button>
                )
              }
            />
          );
        })}
      </List>

      {adminRowId && (
        <>
          <section className="hh-card hh-head">
            <IconBadge icon={Crown} tone="amber" />
            <div className="hh-head__text">
              <h2>Hub admin</h2>
              <p className="hh-meta">{admin?.full_name}</p>
            </div>
            <Button icon={Crown} onClick={() => setHandingOver(true)}>
              Hand over
            </Button>
          </section>
          <Disclosure title="Past hand-overs" icon={History} tone="stone">
            <AdminHistory key={adminId} adminRowId={adminRowId} people={everyone} />
          </Disclosure>
          <Dialog
            open={handingOver}
            onClose={() => setHandingOver(false)}
            title="Hand over the admin role"
            icon={Crown}
            tone="red"
          >
            <HandOver adminRowId={adminRowId} adminId={adminId} people={everyone} />
          </Dialog>
        </>
      )}
      <Dialog open={!!linking} onClose={() => setLinking(null)} title={`Link ${linking?.email ?? 'login'}`} icon={Link2}>
        {linking && (
          <LinkLogin
            login={linking}
            candidates={everyone.filter((p) => !p.has_login && p.active).sort(byName)}
            onDone={() => {
              setLinking(null);
              reloadAll();
            }}
          />
        )}
      </Dialog>
    </div>
  );
}

function LinkLogin({ login, candidates, onDone }: { login: LoginRow; candidates: PersonWithDetails[]; onDone: () => void }) {
  const [pick, setPick] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await setPersonLogin(pick, login.user_id);
      onDone();
    } catch (err) {
      setError(peopleError(err));
      setBusy(false);
    }
  }

  if (candidates.length === 0) return <Notice>Everyone active already has a login. Add the person first.</Notice>;
  return (
    <form className="hh-stack" onSubmit={onSubmit}>
      <div className="hh-field">
        <label htmlFor="pl-person">Person</label>
        <select id="pl-person" value={pick} onChange={(e) => setPick(e.target.value)}>
          <option value="">Choose…</option>
          {candidates.map((p) => (
            <option key={p.id} value={p.id}>
              {p.full_name}
              {p.email ? ` (${p.email})` : ''}
            </option>
          ))}
        </select>
      </div>
      {error && <Notice kind="error">{error}</Notice>}
      <div className="hh-row hh-row--end">
        <Button kind="primary" icon={Link2} type="submit" disabled={!pick || busy}>
          Link
        </Button>
      </div>
    </form>
  );
}

function HandOver({ adminRowId, adminId, people }: { adminRowId: string; adminId: string | null; people: PersonWithDetails[] }) {
  const { refreshAccess } = useAuth();
  const candidates = people.filter((p) => p.active && p.has_login && p.id !== adminId).sort(byName);
  const [pick, setPick] = useState('');
  const [confirmName, setConfirmName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const chosen = candidates.find((p) => p.id === pick);
  const confirmed = !!chosen && confirmName.trim() === chosen.full_name;

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!chosen || !confirmed) return;
    setBusy(true);
    setError(null);
    try {
      await handOverAdmin(adminRowId, chosen.id);
      goTo('#/');
      await refreshAccess();
    } catch (err) {
      setError(peopleError(err));
      setBusy(false);
    }
  }

  if (candidates.length === 0) {
    return <Notice>Nobody can take over yet: the new admin must be active and have a login.</Notice>;
  }
  return (
    <form className="hh-stack" onSubmit={onSubmit}>
      <p>
        <strong>You stop being admin straight away</strong>, and only the new admin can give it back. First give
        yourself the app roles you will still need.
      </p>
      <div>
        <ButtonLink small icon={ArrowUpRight} href={`${RUNBOOKS}/hand-over.md`} newTab>
          Hand-over guide
        </ButtonLink>
      </div>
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
          <option value="">Choose…</option>
          {candidates.map((p) => (
            <option key={p.id} value={p.id}>
              {p.full_name}
            </option>
          ))}
        </select>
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
      <div className="hh-row hh-row--end">
        <Button kind="primary" icon={Crown} type="submit" disabled={!confirmed || busy}>
          {busy ? 'Handing over…' : 'Hand over'}
        </Button>
      </div>
    </form>
  );
}

function AdminHistory({ adminRowId, people }: { adminRowId: string; people: Person[] }) {
  const load = useCallback(() => fetchAdminHistory(adminRowId), [adminRowId]);
  const { data, error } = useLoad(load);
  const name = (id: unknown) => people.find((p) => p.id === id)?.full_name ?? 'Someone no longer listed';
  if (error) return <Notice kind="error">{error}</Notice>;
  if (!data) return <Skeleton rows={1} />;
  return (
    <Log>
      {data
        .filter((e) => e.action !== 'delete')
        .map((e) => (
          <LogItem key={e.id} icon={Crown} tone="amber" date={e.changed_at}>
            {e.action === 'insert'
              ? `${name(e.new_values?.person_id)} became the first admin`
              : `${name(e.old_values?.person_id)} handed over to ${name(e.new_values?.person_id)}`}
          </LogItem>
        ))}
    </Log>
  );
}
