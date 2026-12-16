import { useState, type FormEvent } from 'react';
import { useAuth } from 'core/auth';
import { canEdit, type Person } from 'core/data';
import { Notice } from 'core/ui';
import { createPerson, updatePerson, type PersonDraft } from '../data';
import { usePeople, usePersonKinds } from '../hooks';
import { friendlyError, normalizeInitials, suggestInitials, validatePerson } from '../logic';
import { goTo } from '../nav';

/** Add a person (no personId) or edit one. */
export function PersonFormPage({ personId }: { personId?: string }) {
  const { access } = useAuth();
  const { data, error } = usePeople();

  if (!canEdit(access, 'people')) {
    return <Notice>You can see people but not change them. Ask the HAPs Hub admin for the People editor role.</Notice>;
  }
  if (error) return <Notice kind="error">{error}</Notice>;
  if (!data) return <p className="hh-muted">Loading…</p>;

  const person = personId ? data.people.find((p) => p.id === personId) : undefined;
  if (personId && !person) return <Notice kind="error">This person was not found.</Notice>;
  if (person && person.id === data.adminId && !access?.is_admin) {
    return <Notice>Only the HAPs Hub admin can change the admin&rsquo;s own record.</Notice>;
  }

  return (
    <PersonForm
      key={person?.id ?? 'new'}
      person={person}
      others={data.people}
      isAdminRecord={!!person && person.id === data.adminId}
    />
  );
}

function PersonForm({
  person,
  others,
  isAdminRecord,
}: {
  person?: Person;
  others: Person[];
  isAdminRecord: boolean;
}) {
  const { access, refreshAccess } = useAuth();
  const kinds = usePersonKinds();
  const [fullName, setFullName] = useState(person?.full_name ?? '');
  const [initials, setInitials] = useState(person?.initials ?? '');
  const [email, setEmail] = useState(person?.email ?? '');
  const [kind, setKind] = useState(person?.kind ?? 'lab_member');
  const [affiliation, setAffiliation] = useState(person?.affiliation ?? '');
  const [phone, setPhone] = useState(person?.phone ?? '');
  const [active, setActive] = useState(person?.active ?? true);
  const [notes, setNotes] = useState(person?.notes ?? '');
  const [problems, setProblems] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  const suggestion = suggestInitials(fullName);
  const suggestionTaken = others.some((p) => p.id !== person?.id && p.initials === suggestion);
  // Kinds that can be picked, plus the person's current kind even if it has been retired.
  const kindOptions = kinds.entries.filter((k) => k.active || k.code === person?.kind);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const draft: PersonDraft = {
      full_name: fullName.trim(),
      initials: normalizeInitials(initials) || null,
      email: email.trim() || null,
      kind,
      affiliation: affiliation.trim() || null,
      phone: phone.trim() || null,
      active,
      notes: notes.trim() || null,
    };
    const found = validatePerson(
      { id: person?.id, full_name: draft.full_name, initials: draft.initials ?? '', email: draft.email ?? '' },
      others,
    );
    setProblems(found);
    if (found.length) return;

    setBusy(true);
    try {
      const saved = person ? await updatePerson(person.id, draft) : await createPerson(draft);
      if (saved.id === access?.person?.id) await refreshAccess();
      goTo(`#/person/${saved.id}`);
    } catch (err) {
      setProblems([friendlyError(err)]);
      setBusy(false);
    }
  }

  const title = person ? `Edit ${person.full_name}` : 'Add a person';

  return (
    <form className="hh-stack pp-form" onSubmit={onSubmit} noValidate>
      <div>
        <p className="hh-small">
          <a href={person ? `#/person/${person.id}` : '#/'}>← {person ? 'Back to the person' : 'Back to the list'}</a>
        </p>
        <h1>{title}</h1>
        {!person && (
          <p className="hh-muted">
            Anyone the lab works with can be added, with or without a login. Logins are created by the admin.
          </p>
        )}
      </div>

      <section className="hh-card pp-grid">
        <div className="hh-field pp-grid__wide">
          <label htmlFor="pf-name">Full name (required)</label>
          <input id="pf-name" required autoComplete="off" value={fullName} onChange={(e) => setFullName(e.target.value)} />
          <span className="hh-field__hint">As it should appear in lists, for example Raimon Prats.</span>
        </div>

        <div className="hh-field">
          <label htmlFor="pf-initials">Initials</label>
          <input
            id="pf-initials"
            className="hh-mono"
            maxLength={4}
            autoComplete="off"
            placeholder={suggestion || undefined}
            value={initials}
            onChange={(e) => setInitials(normalizeInitials(e.target.value))}
          />
          <span className="hh-field__hint">
            1 to 4 capital letters, unique. They start this person&rsquo;s standard codes (RP284c).{' '}
            {suggestion && suggestion !== initials && !suggestionTaken && (
              <button type="button" className="hh-button hh-button--link" onClick={() => setInitials(suggestion)}>
                Use {suggestion}
              </button>
            )}
            {suggestion && suggestion !== initials && suggestionTaken && `${suggestion} is already taken.`}
          </span>
        </div>

        <div className="hh-field">
          <label htmlFor="pf-kind">Kind</label>
          <select id="pf-kind" value={kind} onChange={(e) => setKind(e.target.value)}>
            {kindOptions.length === 0 && <option value={kind}>{kind}</option>}
            {kindOptions.map((k) => (
              <option key={k.code} value={k.code}>
                {k.label}
              </option>
            ))}
          </select>
        </div>

        <div className="hh-field">
          <label htmlFor="pf-email">Email</label>
          <input id="pf-email" type="email" autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} />
          <span className="hh-field__hint">
            {person?.user_id
              ? 'Contact email. Changing it here does not change the email they sign in with.'
              : 'If the admin later creates a login with this email, it is linked to this person automatically.'}
          </span>
        </div>

        <div className="hh-field">
          <label htmlFor="pf-phone">Phone</label>
          <input id="pf-phone" type="tel" autoComplete="off" value={phone} onChange={(e) => setPhone(e.target.value)} />
          <span className="hh-field__hint">Visible to everyone with access to the Hub.</span>
        </div>

        <div className="hh-field pp-grid__wide">
          <label htmlFor="pf-affiliation">Organisation</label>
          <input id="pf-affiliation" autoComplete="off" value={affiliation} onChange={(e) => setAffiliation(e.target.value)} />
        </div>

        <div className="hh-field pp-grid__wide">
          <label htmlFor="pf-notes">Notes</label>
          <textarea id="pf-notes" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </div>

        {person && (
          <div className="pp-grid__wide">
            <label className="pp-check">
              <input
                type="checkbox"
                checked={active}
                disabled={isAdminRecord}
                onChange={(e) => setActive(e.target.checked)}
              />
              Active (untick when the person has left; they keep their history and lose access to the data)
            </label>
            {isAdminRecord && (
              <p className="hh-field__hint">
                The Hub admin cannot be marked as left. Hand over the admin role first.
              </p>
            )}
          </div>
        )}
      </section>

      {kinds.error && <Notice kind="error">{kinds.error}</Notice>}
      {problems.length > 0 && (
        <Notice kind="error">
          {problems.length === 1 ? (
            problems[0]
          ) : (
            <ul className="pp-plain-list">
              {problems.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          )}
        </Notice>
      )}

      <div className="hh-row">
        <button className="hh-button hh-button--primary" type="submit" disabled={busy}>
          {busy ? 'Saving…' : person ? 'Save changes' : 'Add person'}
        </button>
        <a className="hh-button" href={person ? `#/person/${person.id}` : '#/'}>
          Cancel
        </a>
      </div>
    </form>
  );
}
