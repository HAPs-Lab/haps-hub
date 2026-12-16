import { useState, type FormEvent } from 'react';
import { useAuth } from 'core/auth';
import { supabase } from 'core/data';
import { Notice } from 'core/ui';

const MIN_LENGTH = 12;

export function AccountPage() {
  const { session, access } = useAuth();
  const [password, setPassword] = useState('');
  const [repeat, setRepeat] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (password.length < MIN_LENGTH) {
      setResult({ ok: false, text: `Use at least ${MIN_LENGTH} characters.` });
      return;
    }
    if (password !== repeat) {
      setResult({ ok: false, text: 'The two passwords do not match.' });
      return;
    }
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) setResult({ ok: false, text: error.message });
    else {
      setResult({ ok: true, text: 'Password changed.' });
      setPassword('');
      setRepeat('');
    }
  }

  return (
    <div className="hh-stack" style={{ maxWidth: '36rem' }}>
      <h1>My account</h1>
      <section className="hh-card hh-stack">
        <h2>Who you are</h2>
        <p>
          {access?.person?.full_name}
          {access?.person?.initials ? ` (${access.person.initials})` : ''}
          <br />
          <span className="hh-muted">{session?.user.email}</span>
        </p>
        <h3>Your roles</h3>
        {access?.is_admin ? (
          <p>HAPs Hub admin: full access to every app.</p>
        ) : access?.roles.length ? (
          <ul>
            {access.roles.map((r) => (
              <li key={r.app}>
                {r.app}: {r.role}
              </li>
            ))}
          </ul>
        ) : (
          <p className="hh-muted">No roles yet.</p>
        )}
      </section>
      <section className="hh-card">
        <form className="hh-stack" onSubmit={onSubmit}>
          <h2>Change password</h2>
          <p className="hh-small hh-muted">
            If the admin gave you a temporary password, replace it here.
          </p>
          <div className="hh-field">
            <label htmlFor="new-password">New password</label>
            <input
              id="new-password"
              type="password"
              autoComplete="new-password"
              minLength={MIN_LENGTH}
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <span className="hh-field__hint">At least {MIN_LENGTH} characters.</span>
          </div>
          <div className="hh-field">
            <label htmlFor="repeat-password">Repeat new password</label>
            <input
              id="repeat-password"
              type="password"
              autoComplete="new-password"
              required
              value={repeat}
              onChange={(e) => setRepeat(e.target.value)}
            />
          </div>
          {result && <Notice kind={result.ok ? 'success' : 'error'}>{result.text}</Notice>}
          <div>
            <button className="hh-button hh-button--primary" type="submit" disabled={busy}>
              {busy ? 'Saving…' : 'Change password'}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
