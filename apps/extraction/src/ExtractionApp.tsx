import { useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react';
import { AuthContext, RequireAccess, useAuth } from 'core/auth';
import { canEdit, canReview, today } from 'core/data';
import { AppShell, Button, Dialog, Notice, Skeleton, ToastProvider, useHashRoute } from 'core/ui';
import { BookOpen, CloudOff, LogOut, TestTubes } from 'core/ui/icons';
import { LabContext, vialNamer, type LabView, type Who } from './context';
import { Lab } from './lab';
import { plural } from './logic';
import { SyncPill } from './SyncPill';
import { BatchesPage } from './pages/BatchesPage';
import { BatchPage } from './pages/BatchPage';
import { BatchSamplesPage } from './pages/BatchSamplesPage';
import { EntryPage } from './pages/EntryPage';
import { NewBatchPage } from './pages/NewBatchPage';
import { ProcedurePage } from './pages/ProcedurePage';
import { ProceduresFilePage } from './pages/ProceduresFilePage';
import { ProceduresPage } from './pages/ProceduresPage';

export function ExtractionApp() {
  return (
    <RequireAccess app="extraction" appName="Extraction Tracker">
      <ToastProvider>
        <SignedIn />
      </ToastProvider>
    </RequireAccess>
  );
}

function SignedIn() {
  const { access } = useAuth();
  const me = access!.person!.id;
  // Someone else signing in on this device starts with their own things.
  return <WithLab key={me} me={me} />;
}

function WithLab({ me }: { me: string }) {
  const auth = useAuth();
  const { access } = auth;
  const [lab] = useState(() => new Lab(me));
  useEffect(() => lab.start(), [lab]);
  const state = useSyncExternalStore(lab.subscribe, lab.get);
  // Until somebody says otherwise: the signed-in person, today. A day chosen by hand holds
  // until midnight, so that nobody goes on with it the next morning.
  const [chosen, setChosen] = useState<Partial<Who> & { on?: string }>({});
  const [leaving, setLeaving] = useState(false);

  const now = today();
  const { lists } = state;
  const view = useMemo<LabView | null>(() => {
    if (!lists) return null;
    const people = new Map(lists.people.map((p) => [p.id, p]));
    const standards = new Map(lists.standards.map((s) => [s.id, s]));
    const list = (name: string) => lists.vocab.filter((v) => v.list === name);
    const roles = list('standard_role');
    const last = new Map(lists.lastVials.map((l) => [l.step_name, l]));
    return {
      lab,
      state,
      me,
      mayEdit: canEdit(access, 'extraction'),
      mayReview: canReview(access, 'extraction'),
      who: chosen.on === now ? { person_id: chosen.person_id ?? me, done_on: chosen.done_on ?? now } : { person_id: me, done_on: now },
      setWho: (who) => setChosen((c) => ({ ...(c.on === now ? c : {}), ...who, on: now })),
      projects: lists.projects,
      procedures: lists.procedures,
      standards: lists.standards,
      staff: lists.people.filter((p) => p.active && ['lab_member', 'student', 'visitor'].includes(p.kind)),
      samplers: list('sampler_media').filter((v) => v.active),
      roles,
      person: (id) => (id ? people.get(id) : undefined),
      network: (id) => lists.projects.find((p) => p.id === id)?.code ?? '',
      procedure: (id) => lists.procedures.find((p) => p.id === id),
      standard: (id) => (id ? standards.get(id) : undefined),
      vialName: vialNamer(standards),
      roleName: (code) => roles.find((r) => r.code === code)?.label ?? code ?? '',
      lastVial: (name) => {
        const found = last.get(name.toLowerCase());
        const standard = found && standards.get(found.standard_id);
        return standard && !standard.empty_vials.includes(found.vial ?? 1) ? found : undefined;
      },
    };
  }, [lists, lab, state, me, access, chosen, now]);

  async function signOut() {
    await lab.send();
    if (lab.get().queue.size && !leaving) return setLeaving(true);
    setLeaving(false);
    await lab.leave();
    await auth.signOut();
  }

  return (
    <AuthContext value={{ ...auth, signOut }}>
      <LabContext value={view}>
        <Frame status={<SyncPill lab={lab} state={state} />}>
          {view ? (
            <Page />
          ) : state.error ? (
            <Notice kind="error">{state.error}</Notice>
          ) : !state.online ? (
            <Notice>There is no connection, and nothing is kept on this device yet. Open the app once with a connection.</Notice>
          ) : state.signedOut ? (
            <SignedOut onSignIn={auth.signOut} />
          ) : (
            <Skeleton rows={4} label="Loading batches…" />
          )}
        </Frame>
        <Dialog open={leaving} onClose={() => setLeaving(false)} title={`${plural(state.queue.size, 'entry', 'entries')} not sent yet`} icon={CloudOff} tone="amber">
          <p>
            If you sign out now, they wait on this device and are sent when you sign in here again. Nobody else who signs in on this device sees them.
          </p>
          <div className="hh-row hh-row--end">
            <Button icon={LogOut} onClick={() => void signOut()}>
              Sign out
            </Button>
            <Button kind="primary" data-autofocus onClick={() => setLeaving(false)}>
              Stay
            </Button>
          </div>
        </Dialog>
      </LabContext>
    </AuthContext>
  );
}

/** The sign-in of this device ran out. What waits stays on the device. */
function SignedOut({ onSignIn }: { onSignIn: () => Promise<void> }) {
  return (
    <div className="hh-stack">
      <Notice>Your sign-in has run out. Sign in again to go on.</Notice>
      <div className="hh-row">
        <Button kind="primary" onClick={() => void onSignIn()}>
          Sign in
        </Button>
      </div>
    </div>
  );
}

function Frame({ status, children }: { status: ReactNode; children: ReactNode }) {
  const section = useHashRoute().split('/')[1] ?? '';
  const procedures = section.startsWith('procedure');
  return (
    <AppShell
      app="extraction"
      appName="Extraction Tracker"
      status={status}
      nav={[
        { href: '#/', label: 'Batches', icon: TestTubes, current: !procedures },
        { href: '#/procedures', label: 'Procedures', icon: BookOpen, current: procedures },
      ]}
    >
      {children}
    </AppShell>
  );
}

function Page() {
  const [, section = '', id = '', more = ''] = useHashRoute().split('/');
  switch (section) {
    case '':
      return <BatchesPage />;
    case 'new':
      return <NewBatchPage />;
    case 'batch':
      return more === 'samples' ? <BatchSamplesPage key={id} id={id} /> : <BatchPage key={id} id={id} />;
    case 'entry':
      // Links from the Review page.
      return <EntryPage key={id} id={id} />;
    case 'procedures':
      return id === 'file' ? <ProceduresFilePage /> : <ProceduresPage />;
    case 'procedure':
      return <ProcedurePage key={id} id={id} />;
    default:
      return (
        <Notice>
          This page does not exist. <a href="#/">See the batches</a>.
        </Notice>
      );
  }
}
