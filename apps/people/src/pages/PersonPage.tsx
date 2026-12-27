import { useCallback, useState, type ReactNode } from 'react';
import { useAuth } from 'core/auth';
import { canEdit, canReview, isLabKind, dayText, type AppRole, type PersonWithDetails } from 'core/data';
import {
  AppBadge,
  Avatar,
  BackLink,
  HUB_HREF,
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
  OpenIn,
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
  ChevronDown,
  Crown,
  History,
  KeyRound,
  Link2,
  LayoutGrid,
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
import { deletePerson, fetchApps, fetchElsewhere, fetchLogins, fetchRoleHistory, fetchRoles, setPersonLogin, setRole } from '../data';
import { kindLook, useLoad, usePeople, usePersonKinds } from '../hooks';
import { effectiveRole, peopleError, roleApps, rolesFor, storedRole } from '../logic';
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
  const isEditor = canReview(access, 'people');
  const isMe = person.id === access?.person?.id;
  const mayEdit = canEdit(access, 'people') && (!isAdminRecord || isAdmin);
  const look = kindLook(person.kind);

  async function onDelete(p: PersonWithDetails) {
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
          {isMe && !mayEdit && (
            <ButtonLink icon={Pencil} href={`${HUB_HREF}#/account`}>
              My details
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

      <ElsewhereSection personId={person.id} />

      {isEditor && <RolesSection person={person} isAdminRecord={isAdminRecord} />}

      {isAdmin && <LoginSection person={person} isAdminRecord={isAdminRecord} onChange={reload} />}

      {isEditor && (
        <Disclosure title="History" icon={History} tone="stone">
          <div className="hh-stack">
            {/* Remounted after a save, so it always includes the latest change. */}
            <HistoryPanel key={person.updated_at} app="people" table="people" recordId={person.id} onRestored={reload} />
            <RoleHistory personId={person.id} />
          </div>
        </Disclosure>
      )}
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

const FIRST_SHOWN = 6;

/** What this person has to do with in other apps, as buttons that open it there. */
function ElsewhereSection({ personId }: { personId: string }) {
  const { access } = useAuth();
  const load = useCallback(() => fetchElsewhere(personId, access), [personId, access]);
  const { data, error } = useLoad(load);
  if (error) return <Notice kind="error">{error}</Notice>;
  if (!data) return null;
  const groups = [
    {
      title: 'Contact of',
      app: 'sites',
      page: 'sites',
      items: data.sites.map((s) => ({ id: s.id, label: s.until ? `${s.code}, until ${s.until.slice(0, 4)}` : s.code })),
    },
    { title: 'Leads', app: 'sites', page: 'projects', items: data.projects.map((p) => ({ id: p.id, label: p.code })) },
    { title: 'Standards made', app: 'standards', page: 'standards', items: data.standards.map((s) => ({ id: s.id, label: s.code })) },
    { title: 'Curves made', app: 'standards', page: 'calibration_curves', items: data.curves.map((c) => ({ id: c.id, label: c.prepared_on ? `${c.name}, ${dayText(c.prepared_on)}` : c.name })) },
  ].filter((g) => g.items.length > 0);
  if (!groups.length) return null;
  return (
    <section className="hh-card hh-stack">
      <h2>In other apps</h2>
      <dl className="pp-elsewhere">
        {groups.map((g) => (
          <ElsewhereGroup key={g.title} {...g} />
        ))}
      </dl>
    </section>
  );
}

function ElsewhereGroup({ title, app, page, items }: { title: string; app: string; page: string; items: { id: string; label: string }[] }) {
  const [all, setAll] = useState(false);
  const shown = all ? items : items.slice(0, FIRST_SHOWN);
  return (
    <div>
      <dt>{title}</dt>
      <dd>
        {shown.map((i) => (
          <OpenIn key={i.id} app={app} page={page} id={i.id} label={i.label} />
        ))}
        {shown.length < items.length && (
          <Button small icon={ChevronDown} onClick={() => setAll(true)}>
            All {items.length}
          </Button>
        )}
      </dd>
    </div>
  );
}

const ROLE_OPTIONS: Record<AppRole | 'none', SegmentOption<AppRole | 'none'>> = {
  none: { value: 'none', label: 'None', icon: MinusCircle, tone: 'stone' },
  viewer: { value: 'viewer', ...ROLE_LOOKS.viewer },
  contributor: { value: 'contributor', ...ROLE_LOOKS.contributor },
  editor: { value: 'editor', ...ROLE_LOOKS.editor },
};

const ALL_APPS = 'all';

/** The person's role in each app; the admin changes them here. */
function RolesSection({ person, isAdminRecord }: { person: PersonWithDetails; isAdminRecord: boolean }) {
  const { access, refreshAccess } = useAuth();
  const isAdmin = !!access?.is_admin;
  const load = useCallback(async () => {
    const [apps, roles] = await Promise.all([fetchApps(), fetchRoles(person.id)]);
    return { apps: roleApps(apps), roles };
  }, [person.id]);
  const { data, error, reload } = useLoad(load);
  const [saving, setSaving] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  async function change(row: string, apps: string[], role: AppRole | 'none') {
    setSaving(row);
    setSaveError(null);
    try {
      await setRole(person.id, apps, storedRole(person.kind, role));
      reload();
      if (person.id === access?.person?.id) await refreshAccess();
    } catch (e) {
      setSaveError(peopleError(e));
    } finally {
      setSaving(null);
    }
  }

  const roleOf = (app: string) => effectiveRole(person.kind, data?.roles.find((r) => r.app === app)?.role);
  // People is left out: its editors see everyone's private details, so that is a choice of its own.
  const others = (data?.apps ?? []).map((a) => a.key).filter((key) => key !== 'people');
  const sameRole = others.every((key) => roleOf(key) === roleOf(others[0]!)) ? roleOf(others[0] ?? '') : null;
  const shownApps = isAdmin ? data?.apps : data?.apps.filter((a) => roleOf(a.key) !== 'none');

  return (
    <section className="hh-card hh-stack">
      <h2>Apps</h2>
      {isAdminRecord ? (
        <Notice>The Hub admin can do everything in every app. Roles set here apply after a hand-over.</Notice>
      ) : !person.active ? (
        <Notice>Marked as left, so these roles have no effect.</Notice>
      ) : (
        !person.has_login && <Notice>No login yet: these roles start working once there is one.</Notice>
      )}
      {(saveError ?? error) && <Notice kind="error">{saveError ?? error}</Notice>}
      {!data && !error && <Skeleton rows={3} />}
      {isAdmin && data && isLabKind(person.kind) && (
        <p className="hh-small hh-muted">Lab members and students see every app. Give more only where they add, edit or approve.</p>
      )}
      {shownApps?.length === 0 && <p className="hh-muted">No apps.</p>}
      <ul className="pp-roles">
        {isAdmin && data && (
          <li className="pp-roles__all">
            <IconBadge icon={LayoutGrid} tone="teal" look="soft" />
            <span className="hh-grow">
              All apps
              <span className="hh-meta pp-line">Except People</span>
            </span>
            <Segmented
              label="Role in all apps except People"
              compact
              value={sameRole ?? ''}
              disabled={saving !== null}
              options={rolesFor(person.kind, ALL_APPS).map((r) => ROLE_OPTIONS[r])}
              onChange={(r) => r && void change(ALL_APPS, others, r)}
            />
          </li>
        )}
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
                  disabled={saving !== null}
                  options={rolesFor(person.kind, app.key).map((r) => ROLE_OPTIONS[r])}
                  onChange={(r) => void change(app.key, [app.key], r)}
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
  person: PersonWithDetails;
  isAdminRecord: boolean;
  onChange: () => void;
}) {
  const { data: logins, error, reload } = useLoad(fetchLogins);
  const [pick, setPick] = useState('');
  const [busy, setBusy] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [confirmDialog, confirm] = useConfirm();

  const mine = logins?.find((l) => l.person_id === person.id);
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
      {logins && person.has_login && (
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
      {logins && !person.has_login && (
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
