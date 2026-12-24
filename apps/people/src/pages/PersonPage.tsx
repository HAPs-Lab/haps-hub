import { useCallback, useState, type ReactNode } from 'react';
import { useAuth } from 'core/auth';
import { canEdit, type AppRole, type Person } from 'core/data';
import {
  AppBadge,
  Avatar,
  BackLink,
  Button,
  ButtonLink,
  Chip,
  Disclosure,
  HistoryPanel,
  IconBadge,
  IconButton,
  Log,
  LogItem,
  Notice,
  PendingBar,
  ROLE_LOOKS,
  Segmented,
  Skeleton,
  type SegmentOption,
  type Tone,
  useConfirm,
  When,
} from 'core/ui';
import {
  Building2,
  Crown,
  History,
  KeyRound,
  Link2,
  Link2Off,
  Lock,
  Mail,
  MinusCircle,
  Pencil,
  Phone,
  ShieldCheck,
  StickyNote,
  Trash2,
  type LucideIcon,
} from 'core/ui/icons';
import { deletePerson, fetchApps, fetchLogins, fetchRoleHistory, fetchRoles, setPersonLogin, setRole } from '../data';
import { kindLook, useLoad, usePeople, usePersonKinds } from '../hooks';
import { peopleError, roleApps } from '../logic';
import { goTo } from '../nav';

export function PersonPage({ personId }: { personId: string }) {
  const { access } = useAuth();
  const { data, error, reload } = usePeople();
  const kinds = usePersonKinds();
  const [actionError, setActionError] = useState<string | null>(null);
  const [confirmDialog, confirm] = useConfirm();

  if (error && !data) return <Notice kind="error">{error}</Notice>;
  if (!data) return <Skeleton rows={3} />;
  const person = data.people.find((p) => p.id === personId);
  if (!person) {
    return (
      <Notice kind="error">
        This person was not found. <a href="#/">See everyone</a>.
      </Notice>
    );
  }

  const isAdmin = !!access?.is_admin;
  const isAdminRecord = person.id === data.adminId;
  const mayEdit = canEdit(access, 'people') && (!isAdminRecord || isAdmin);
  const look = kindLook(person.kind);

  async function onDelete(p: Person) {
    const ok = await confirm({
      title: `Delete ${p.full_name}?`,
      text: 'Only for entries made by mistake. If they have left, edit them and switch Active off instead.',
      action: 'Delete',
      icon: Trash2,
    });
    if (!ok) return;
    try {
      await deletePerson(p.id);
      goTo('#/');
    } catch (e) {
      setActionError(peopleError(e));
    }
  }

  return (
    <div className="hh-stack">
      <div className="hh-title">
        <BackLink href="#/" label="Everyone" />
        <Avatar name={person.full_name} initials={person.initials} tone={look.tone} quiet={!person.active} />
        <h1>{person.full_name}</h1>
        <div className="hh-row">
          {isAdmin && !isAdminRecord && (
            <IconButton icon={Trash2} label="Delete" tone="red" onClick={() => void onDelete(person)} />
          )}
          {mayEdit && (
            <ButtonLink kind="primary" icon={Pencil} href={`#/person/${person.id}/edit`}>
              Edit
            </ButtonLink>
          )}
        </div>
      </div>
      {person.needs_review && (
        <PendingBar
          key={person.updated_at}
          app="people"
          table="people"
          recordId={person.id}
          name={person.full_name}
          onDone={(removed) => (removed ? goTo('#/') : reload())}
        />
      )}
      {actionError && <Notice kind="error">{actionError}</Notice>}
      <section className="hh-card">
        <ul className="hh-facts">
          <Fact icon={look.icon} tone={look.tone}>
            {kinds.label(person.kind)}
            {!person.active && ' (left)'}
          </Fact>
          {isAdminRecord && (
            <Fact icon={Crown} tone="amber">
              Hub admin
            </Fact>
          )}
          {person.affiliation && (
            <Fact icon={Building2} tone="coral">
              {person.affiliation}
            </Fact>
          )}
          {person.email && (
            <Fact icon={Mail} tone="blue" href={`mailto:${person.email}`}>
              {person.email}
            </Fact>
          )}
          {person.phone && (
            <Fact icon={Phone} tone="green" href={`tel:${person.phone.replace(/[^\d+]/g, '')}`}>
              {person.phone}
            </Fact>
          )}
          {person.notes && (
            <Fact icon={StickyNote} tone="amber">
              {person.notes}
            </Fact>
          )}
        </ul>
      </section>

      <RolesSection person={person} isAdminRecord={isAdminRecord} />

      {isAdmin && <LoginSection person={person} isAdminRecord={isAdminRecord} onChange={reload} />}

      <Disclosure title="History" icon={History} tone="stone">
        <div className="hh-stack">
          {/* Remounted after a save, so it always includes the latest change. */}
          <HistoryPanel key={person.updated_at} app="people" table="people" recordId={person.id} onRestored={reload} />
          <RoleHistory personId={person.id} />
        </div>
      </Disclosure>
      {confirmDialog}
    </div>
  );
}

function Fact({
  icon,
  tone,
  href,
  children,
}: {
  icon: LucideIcon;
  tone: Tone;
  href?: string;
  children: ReactNode;
}) {
  const body = (
    <>
      <IconBadge icon={icon} tone={tone} look="soft" />
      <span>{children}</span>
    </>
  );
  return <li>{href ? <a href={href}>{body}</a> : body}</li>;
}

const ROLE_OPTIONS: SegmentOption<AppRole | 'none'>[] = [
  { value: 'none', label: 'None', icon: MinusCircle, tone: 'stone' },
  ...(['viewer', 'contributor', 'editor'] as const).map((value) => ({ value, ...ROLE_LOOKS[value] })),
];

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
      setSaveError(peopleError(e));
    } finally {
      setSaving(null);
    }
  }

  const roleOf = (app: string) => data?.roles.find((r) => r.app === app)?.role ?? 'none';
  const shownApps = isAdmin ? data?.apps : data?.apps.filter((a) => roleOf(a.key) !== 'none');

  return (
    <section className="hh-card hh-stack">
      <h2>Apps</h2>
      {isAdminRecord ? (
        <Notice>The Hub admin can do everything in every app. Roles set here apply after a hand-over.</Notice>
      ) : !person.active ? (
        <Notice>Marked as left, so these roles have no effect.</Notice>
      ) : (
        !person.user_id && <Notice>No login yet: these roles start working once there is one.</Notice>
      )}
      {(saveError ?? error) && <Notice kind="error">{saveError ?? error}</Notice>}
      {!data && !error && <Skeleton rows={3} />}
      {shownApps?.length === 0 && <p className="hh-muted">No apps.</p>}
      <ul className="pp-roles">
        {shownApps?.map((app) => {
          const role = roleOf(app.key);
          return (
            <li key={app.key}>
              <AppBadge app={app.key} look={role === 'none' ? 'soft' : 'full'} />
              <span className="hh-grow">
                {app.name}
                {isAdmin && <span className="hh-meta pp-role">{role === 'none' ? 'None' : ROLE_LOOKS[role].label}</span>}
              </span>
              {isAdmin ? (
                <Segmented
                  label={`Role in ${app.name}`}
                  compact
                  value={role}
                  disabled={saving === app.key}
                  options={ROLE_OPTIONS}
                  onChange={(r) => void change(app.key, r)}
                />
              ) : (
                role !== 'none' && (
                  <Chip icon={ROLE_LOOKS[role].icon} tone={ROLE_LOOKS[role].tone}>
                    {ROLE_LOOKS[role].label}
                  </Chip>
                )
              )}
            </li>
          );
        })}
      </ul>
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
  const [confirmDialog, confirm] = useConfirm();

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
      setSaveError(peopleError(e));
    } finally {
      setBusy(false);
    }
  }

  async function unlink() {
    const ok = await confirm({
      title: `Unlink ${person.full_name}’s login?`,
      text: 'They will not see any data when they sign in, until the login is linked again.',
      action: 'Unlink',
      icon: Link2Off,
    });
    if (ok) await save(null);
  }

  return (
    <section className="hh-card hh-stack">
      <h2>Login</h2>
      {(saveError ?? error) && <Notice kind="error">{saveError ?? error}</Notice>}
      {!logins && !error && <Skeleton rows={1} />}
      {logins && person.user_id && (
        <div className="hh-head">
          <IconBadge icon={KeyRound} tone="green" look="soft" />
          <div className="hh-head__text">
            {mine?.email ?? 'Unknown login'}
            <p className="hh-meta">
              {mine?.last_sign_in_at ? (
                <>
                  Last here <When date={mine.last_sign_in_at} />
                </>
              ) : (
                'Never signed in'
              )}
            </p>
          </div>
          {isAdminRecord ? (
            <Chip icon={Lock} title="Hand over the admin role first to change this login.">
              Admin login
            </Chip>
          ) : (
            <Button icon={Link2Off} tone="red" disabled={busy} onClick={() => void unlink()}>
              Unlink
            </Button>
          )}
        </div>
      )}
      {logins && !person.user_id && (
        <>
          <p className="hh-small hh-muted">
            Create one in Supabase with this person&rsquo;s email and it links by itself (
            <a
              href="https://github.com/HAPs-Lab/haps-hub/blob/main/docs/runbooks/add-user.md"
              target="_blank"
              rel="noreferrer"
            >
              how to
            </a>
            ){free.length > 0 && ', or link an existing one'}.
          </p>
          {free.length > 0 && (
            <div className="hh-row">
              <select
                className="hh-control pp-select"
                aria-label="Login to link"
                value={pick}
                onChange={(e) => setPick(e.target.value)}
              >
                <option value="">Choose a login…</option>
                {free.map((l) => (
                  <option key={l.user_id} value={l.user_id}>
                    {l.email}
                  </option>
                ))}
              </select>
              <Button kind="primary" icon={Link2} disabled={!pick || busy} onClick={() => void save(pick)}>
                Link
              </Button>
            </div>
          )}
        </>
      )}
      {confirmDialog}
    </section>
  );
}

/** Role changes for one person, in plain words. */
function RoleHistory({ personId }: { personId: string }) {
  const load = useCallback(async () => {
    const [entries, apps] = await Promise.all([fetchRoleHistory(personId), fetchApps()]);
    return { entries, names: new Map(apps.map((a) => [a.key, a.name])) };
  }, [personId]);
  const { data, error } = useLoad(load);
  if (error) return <Notice kind="error">{error}</Notice>;
  if (!data || data.entries.length === 0) return null;
  return (
    <>
      <h3>Access changes</h3>
      <Log>
        {data.entries.map((e) => {
          const before = e.old_values as { app?: string; role?: string } | null;
          const after = e.new_values as { app?: string; role?: string } | null;
          const key = after?.app ?? before?.app ?? '';
          const app = data.names.get(key) ?? key;
          return (
            <LogItem
              key={e.id}
              icon={e.action === 'delete' ? MinusCircle : ShieldCheck}
              tone={e.action === 'delete' ? 'red' : 'green'}
              date={e.changed_at}
            >
              <strong>{e.changed_by_person?.full_name ?? 'System'}</strong>{' '}
              {e.action === 'delete' ? `removed access to ${app}` : `made them ${after?.role} in ${app}`}
            </LogItem>
          );
        })}
      </Log>
    </>
  );
}
