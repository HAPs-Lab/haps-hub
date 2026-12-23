import { useState, type FormEvent } from 'react';
import { useAuth } from './context';
import { HubMark } from '../ui/Badges';
import { Button, IconButton } from '../ui/Controls';
import { Notice } from '../ui/Feedback';
import { Eye, EyeOff, KeyRound, Mail } from '../ui/icons';

export function SignIn({ appName }: { appName?: string }) {
  const { signIn } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [visible, setVisible] = useState(false);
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
        <div className="hh-signin__head">
          <HubMark />
          <h1>{appName ?? 'HAPs Hub'}</h1>
        </div>
        <form className="hh-stack" onSubmit={onSubmit}>
          <div className="hh-field">
            <label htmlFor="hh-email">Email</label>
            <div className="hh-input">
              <Mail aria-hidden="true" />
              <input
                id="hh-email"
                type="email"
                autoComplete="username"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
          </div>
          <div className="hh-field">
            <label htmlFor="hh-password">Password</label>
            <div className="hh-input">
              <KeyRound aria-hidden="true" />
              <input
                id="hh-password"
                type={visible ? 'text' : 'password'}
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <IconButton
                small
                className="hh-button--bare"
                icon={visible ? EyeOff : Eye}
                label={visible ? 'Hide password' : 'Show password'}
                onClick={() => setVisible(!visible)}
              />
            </div>
          </div>
          {message && <Notice kind="error">{message}</Notice>}
          <Button kind="primary" type="submit" disabled={busy}>
            {busy ? 'Signing in…' : 'Sign in'}
          </Button>
        </form>
        <p className="hh-small hh-muted hh-signin__help">No account or lost password? Ask the Hub admin.</p>
      </div>
    </main>
  );
}
