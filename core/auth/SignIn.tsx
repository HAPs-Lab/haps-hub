import { useState, type FormEvent, type ReactNode } from 'react';
import { useAuth } from './context';

export function SignIn({ appName, footer }: { appName?: string; footer?: ReactNode }) {
  const { signIn } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMessage(await signIn(email.trim(), password));
    setBusy(false);
  }

  return (
    <main className="hh-center">
      <div className="hh-card hh-signin hh-stack">
        <div>
          <h1>HAPs Hub</h1>
          <p className="hh-muted">
            {appName ? `Sign in to open ${appName}.` : 'Sign in with the account the lab admin gave you.'}
          </p>
        </div>
        <form className="hh-stack" onSubmit={onSubmit}>
          <div className="hh-field">
            <label htmlFor="hh-email">Email</label>
            <input
              id="hh-email"
              type="email"
              autoComplete="username"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <div className="hh-field">
            <label htmlFor="hh-password">Password</label>
            <input
              id="hh-password"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
          {message && (
            <p className="hh-alert hh-alert--error" role="alert">
              {message}
            </p>
          )}
          <button className="hh-button hh-button--primary" type="submit" disabled={busy}>
            {busy ? 'Signing in…' : 'Sign in'}
          </button>
        </form>
        <p className="hh-small hh-muted">
          Forgot your password or need an account? Ask the HAPs Hub admin.
        </p>
        {footer}
      </div>
    </main>
  );
}
