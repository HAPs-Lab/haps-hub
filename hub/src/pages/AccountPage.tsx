import { useState, type FormEvent } from 'react';
import { useAuth } from 'core/auth';
import { supabase } from 'core/data';
import { AppBadge, Avatar, BackLink, Button, Dialog, IconBadge, Notice, ROLE_LOOKS, useLoad } from 'core/ui';
import { Crown, KeyRound, LogOut } from 'core/ui/icons';
import { fetchApps } from '../apps';

const MIN_LENGTH = 12;

export function AccountPage() {
  const { session, access, signOut } = useAuth();
  const { data: apps } = useLoad(fetchApps);
  const [changing, setChanging] = useState(false);
  const [changed, setChanged] = useState(false);
  const name = access?.person?.full_name ?? '';

  return (
    <div className="hh-stack">
      <div className="hh-title">
        <BackLink href="#/" label="All apps" />
        <h1>My account</h1>
      </div>
      <section className="hh-card hh-head">
        <Avatar name={name} initials={access?.person?.initials} tone="amber" />
        <div className="hh-head__text">
          <h2>{name}</h2>
          <p className="hh-meta">{session?.user.email}</p>
        </div>
        <div className="hh-row">
          <Button icon={KeyRound} onClick={() => setChanging(true)}>
            Change password
          </Button>
          <Button icon={LogOut} onClick={() => void signOut()}>
            Sign out
          </Button>
        </div>
      </section>
      {changed && <Notice kind="success">Password changed.</Notice>}
      <section className="hh-card hh-stack">
        <h2>My apps</h2>
        <ul className="hh-facts">
          {access?.is_admin ? (
            <li>
              <IconBadge icon={Crown} tone="amber" />
              <span>
                Hub admin
                <span className="hh-meta hb-line">Everything in every app</span>
              </span>
            </li>
          ) : (
            access?.roles.map((r) => (
              <li key={r.app}>
                <AppBadge app={r.app} />
                <span>
                  {apps?.find((x) => x.key === r.app)?.name ?? r.app}
                  <span className="hh-meta hb-line">{ROLE_LOOKS[r.role].does}</span>
                </span>
              </li>
            ))
          )}
        </ul>
        {!access?.is_admin && !access?.roles.length && <p className="hh-muted">No apps yet.</p>}
      </section>
      <Dialog open={changing} onClose={() => setChanging(false)} title="Change password" icon={KeyRound}>
        <PasswordForm
          onDone={() => {
            setChanging(false);
            setChanged(true);
          }}
        />
      </Dialog>
    </div>
  );
}

function PasswordForm({ onDone }: { onDone: () => void }) {
  const [password, setPassword] = useState('');
  const [repeat, setRepeat] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (password.length < MIN_LENGTH) return setProblem(`Use at least ${MIN_LENGTH} characters.`);
    if (password !== repeat) return setProblem('The two passwords do not match.');
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) setProblem(error.message);
    else onDone();
  }

  return (
    <form className="hh-stack" onSubmit={onSubmit}>
      <div className="hh-field">
        <label htmlFor="new-password">New password</label>
        <input
          id="new-password"
          type="password"
          autoComplete="new-password"
          minLength={MIN_LENGTH}
          required
          aria-describedby="new-password-hint"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <span id="new-password-hint" className="hh-field__hint">
          At least {MIN_LENGTH} characters.
        </span>
      </div>
      <div className="hh-field">
        <label htmlFor="repeat-password">Repeat it</label>
        <input
          id="repeat-password"
          type="password"
          autoComplete="new-password"
          required
          value={repeat}
          onChange={(e) => setRepeat(e.target.value)}
        />
      </div>
      {problem && <Notice kind="error">{problem}</Notice>}
      <div className="hh-row hh-row--end">
        <Button kind="primary" type="submit" disabled={busy}>
          {busy ? 'Saving…' : 'Save password'}
        </Button>
      </div>
    </form>
  );
}
