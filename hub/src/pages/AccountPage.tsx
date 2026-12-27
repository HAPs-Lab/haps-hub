import { useState, type FormEvent } from 'react';
import { useAuth } from 'core/auth';
import { friendlyError, supabase, type Access } from 'core/data';
import { AppBadge, Avatar, BackLink, Button, Dialog, IconBadge, Notice, ROLE_LOOKS, useLoad } from 'core/ui';
import { Building2, Crown, KeyRound, LogOut, Mail, Pencil, Phone, UserRound } from 'core/ui/icons';
import { fetchApps } from '../apps';

const MIN_LENGTH = 12;

export function AccountPage() {
  const { session, access, signOut, refreshAccess } = useAuth();
  const { data: apps } = useLoad(fetchApps);
  const [changing, setChanging] = useState(false);
  const [correcting, setCorrecting] = useState(false);
  const [done, setDone] = useState<string | null>(null);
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
      {done && <Notice kind="success">{done}</Notice>}
      {access?.person && (
        <section className="hh-card hh-stack">
          <div className="hh-row">
            <h2 className="hh-grow">My details</h2>
            <Button small kind="soft" icon={Pencil} onClick={() => setCorrecting(true)}>
              Edit
            </Button>
          </div>
          <ul className="hh-facts">
            {[
              { icon: Phone, value: access.person.phone, none: 'No phone' },
              { icon: Mail, value: access.person.email, none: 'No contact email' },
              { icon: Building2, value: access.person.affiliation, none: 'No organisation' },
            ].map(({ icon, value, none }) => (
              <li key={none}>
                <IconBadge icon={icon} tone={value ? 'blue' : 'stone'} look="soft" />
                <span className={value ? undefined : 'hh-muted'}>{value || none}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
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
            // Apps still to come have roles already, but nothing to open.
            access?.roles.filter((r) => apps?.some((a) => a.key === r.app && a.status === 'live')).map((r) => (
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
      <Dialog open={correcting} onClose={() => setCorrecting(false)} title="My details" icon={UserRound}>
        {access?.person && (
          <DetailsForm
            person={access.person}
            onDone={async () => {
              await refreshAccess();
              setCorrecting(false);
              setDone('Details saved.');
            }}
          />
        )}
      </Dialog>
      <Dialog open={changing} onClose={() => setChanging(false)} title="Change password" icon={KeyRound}>
        <PasswordForm
          onDone={() => {
            setChanging(false);
            setDone('Password changed.');
          }}
        />
      </Dialog>
    </div>
  );
}

/** What people correct about themselves; names and initials are changed in People. */
function DetailsForm({ person, onDone }: { person: NonNullable<Access['person']>; onDone: () => Promise<void> }) {
  const [phone, setPhone] = useState(person.phone ?? '');
  const [email, setEmail] = useState(person.email ?? '');
  const [affiliation, setAffiliation] = useState(person.affiliation ?? '');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (email.trim() && !/^[^@\s]+@[^@\s]+$/.test(email.trim())) return setProblem('That email does not look right.');
    setBusy(true);
    setProblem(null);
    const { error } = await supabase.rpc('update_my_details', { p_email: email, p_phone: phone, p_affiliation: affiliation });
    if (error) {
      setProblem(error.code === '23505' ? 'Another person already has this email.' : friendlyError(error));
      setBusy(false);
    } else await onDone();
  }

  return (
    <form className="hh-stack" onSubmit={onSubmit} noValidate>
      <div className="hh-field">
        <label htmlFor="my-phone">Phone</label>
        <input id="my-phone" type="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
      </div>
      <div className="hh-field">
        <label htmlFor="my-email">Contact email</label>
        <input id="my-email" type="email" autoComplete="email" aria-describedby="my-email-hint" value={email} onChange={(e) => setEmail(e.target.value)} />
        <span id="my-email-hint" className="hh-field__hint">
          The email you sign in with does not change.
        </span>
      </div>
      <div className="hh-field">
        <label htmlFor="my-affiliation">Organisation</label>
        <input id="my-affiliation" autoComplete="organization" value={affiliation} onChange={(e) => setAffiliation(e.target.value)} />
      </div>
      <p className="hh-small hh-muted">People editors and the admin see your phone and email. If you are the contact of a site, everyone who sees sites or samples does too.</p>
      {problem && <Notice kind="error">{problem}</Notice>}
      <div className="hh-row hh-row--end">
        <Button kind="primary" type="submit" disabled={busy}>
          {busy ? 'Saving…' : 'Save'}
        </Button>
      </div>
    </form>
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
