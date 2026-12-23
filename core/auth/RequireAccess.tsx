import type { ReactNode } from 'react';
import { useAuth } from './context';
import { SignIn } from './SignIn';
import { canView } from '../data/access';
import { HubMark } from '../ui/Badges';
import { Button } from '../ui/Controls';
import { Loading, Notice } from '../ui/Feedback';
import { LogOut } from '../ui/icons';

/**
 * Gate for an app's screens: shows the sign-in form to visitors and a plain
 * message to people without a role in this app. The database still refuses
 * their reads and writes; this only keeps the screen tidy.
 */
export function RequireAccess({
  app,
  appName,
  children,
}: {
  /** App key from the apps table, or null for the Hub (any signed-in person). */
  app: string | null;
  appName: string;
  children: ReactNode;
}) {
  const { loading, session, access, error, signOut } = useAuth();
  // Right after signing in, the person's roles take a moment to arrive.
  if (loading || (session && !access && !error)) return <Loading />;
  if (!session) return <SignIn appName={app ? appName : undefined} />;

  const blocked = error
    ? `We could not load your access: ${error}`
    : !access?.person
      ? 'Your account is not set up yet. Ask the HAPs Hub admin to add you.'
      : app && !canView(access, app)
        ? `You do not have access to ${appName}. Ask the HAPs Hub admin for a role.`
        : null;

  if (blocked) {
    return (
      <main className="hh-center">
        <div className="hh-card hh-signin hh-stack">
          <div className="hh-signin__head">
            <HubMark />
            <h1>HAPs Hub</h1>
          </div>
          <Notice>{blocked}</Notice>
          <p className="hh-small hh-muted">Signed in as {session.user.email}</p>
          <Button icon={LogOut} onClick={() => void signOut()}>
            Sign out
          </Button>
        </div>
      </main>
    );
  }
  return <>{children}</>;
}
