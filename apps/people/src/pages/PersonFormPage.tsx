import { useState, type FormEvent } from 'react';
import { useAuth } from 'core/auth';
import { canEdit, createPerson, updatePerson, type PersonWithDetails } from 'core/data';
import { Avatar, Button, ButtonLink, Notice, Skeleton, Switch } from 'core/ui';
import { Check, X } from 'core/ui/icons';
import type { PersonDraft } from '../data';
import { kindLook, usePeople, usePersonKinds } from '../hooks';
import { normalizeInitials, peopleError, suggestInitials, validatePerson } from '../logic';
import { goTo } from '../nav';

/** Add a person (no personId) or edit one. */
export function PersonFormPage({ personId }: { personId?: string }) {
  const { access } = useAuth();
  const { data, error } = usePeople();

  if (!canEdit(access, 'people')) {
    return <Notice>You can see people but not change them. Ask the Hub admin for the editor role. Your own phone, email and organisation are in My account.</Notice>;
  }
  if (error && !data) return <Notice kind="error">{error}</Notice>;
  if (!data) return <Skeleton rows={3} />;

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
  person?: PersonWithDetails;
  others: PersonWithDetails[];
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

  // The kind decides which apps someone sees, and leaving closes them all.
  const adminOnly = !!person?.has_login && !access?.is_admin;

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
      const saved = person ? await updatePerson(person, draft) : await createPerson(draft);
      if (saved.id === access?.person?.id) await refreshAccess();
      goTo(`#/person/${saved.id}`);
    } catch (err) {
      setProblems([peopleError(err)]);
      setBusy(false);
    }
  }

  return (
    <form className="hh-stack" onSubmit={onSubmit} noValidate>
      <div className="hh-title">
        <Avatar
          name={fullName || '+'}
          initials={normalizeInitials(initials)}
          tone={kindLook(kind).tone}
          quiet={!active}
        />
        <h1>{person ? person.full_name : 'New person'}</h1>
        <div className="hh-row">
          <ButtonLink compact icon={X} href={person ? `#/person/${person.id}` : '#/'}>
            Cancel
          </ButtonLink>
          <Button kind="primary" icon={Check} type="submit" disabled={busy}>
            {busy ? 'Saving…' : 'Save'}
          </Button>
        </div>
      </div>

      {kinds.error && <Notice kind="error">{kinds.error}</Notice>}
      {problems.length > 0 && (
        <Notice kind="error">
          {problems.map((p) => (
            <p key={p}>{p}</p>
          ))}
        </Notice>
      )}
      <section className="hh-card pp-grid">
        <fieldset className="pp-kinds pp-grid__wide" disabled={adminOnly}>
          <legend className="hh-label">Kind</legend>
          <div className="hh-row">
            {kindOptions.map((k) => {
              const { icon: Icon, tone } = kindLook(k.code);
              return (
                <label key={k.code} className="hh-pick" data-tone={tone}>
                  <input
                    type="radio"
                    name="kind"
                    value={k.code}
                    checked={kind === k.code}
                    onChange={() => setKind(k.code)}
                  />
                  <Icon aria-hidden="true" />
                  <span className="hh-text">{k.label}</span>
                </label>
              );
            })}
          </div>
          <span className="hh-field__hint">
            {adminOnly ? 'Has a login, so only the admin can change this.' : 'Lab members and students with a login see every app.'}
          </span>
        </fieldset>

        <div className="hh-field">
          <label htmlFor="pf-name">Full name</label>
          <input id="pf-name" required autoComplete="off" value={fullName} onChange={(e) => setFullName(e.target.value)} />
        </div>

        <div className="hh-field">
          <label htmlFor="pf-initials">Initials</label>
          <div className="hh-row pp-nowrap">
            <input
              id="pf-initials"
              className="hh-mono"
              maxLength={4}
              autoComplete="off"
              placeholder={suggestion || undefined}
              aria-describedby="pf-initials-hint"
              value={initials}
              onChange={(e) => setInitials(normalizeInitials(e.target.value))}
            />
            {suggestion && suggestion !== initials && !suggestionTaken && (
              <Button kind="soft" onClick={() => setInitials(suggestion)}>
                Use {suggestion}
              </Button>
            )}
          </div>
          <span id="pf-initials-hint" className="hh-field__hint">
            {suggestion && suggestion !== initials && suggestionTaken
              ? `${suggestion} is already taken.`
              : 'Unique. They start standard codes, like RP284c.'}
          </span>
        </div>

        <div className="hh-field">
          <label htmlFor="pf-email">Email</label>
          <input
            id="pf-email"
            type="email"
            autoComplete="off"
            aria-describedby="pf-email-hint"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <span id="pf-email-hint" className="hh-field__hint">
            {person?.has_login ? 'Does not change the email they sign in with.' : 'A login with this email links by itself.'}
          </span>
        </div>

        <div className="hh-field">
          <label htmlFor="pf-phone">Phone</label>
          <input
            id="pf-phone"
            type="tel"
            autoComplete="off"
            aria-describedby="pf-phone-hint"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />
          <span id="pf-phone-hint" className="hh-field__hint">
            Shown to editors. For site contacts, also to everyone who sees sites or samples.
          </span>
        </div>

        <div className="hh-field pp-grid__wide">
          <label htmlFor="pf-affiliation">Organisation</label>
          <input id="pf-affiliation" autoComplete="off" value={affiliation} onChange={(e) => setAffiliation(e.target.value)} />
        </div>

        <div className="hh-field pp-grid__wide">
          <label htmlFor="pf-notes">Notes</label>
          <textarea id="pf-notes" rows={2} aria-describedby="pf-notes-hint" value={notes} onChange={(e) => setNotes(e.target.value)} />
          <span id="pf-notes-hint" className="hh-field__hint">
            Only for editors and the admin.
          </span>
        </div>

        {person && (
          <div className="pp-grid__wide">
            <Switch
              label="Active"
              hint={
                isAdminRecord
                  ? 'Hand over the admin role first to mark the admin as left.'
                  : adminOnly
                    ? 'Has a login, so only the admin can change this.'
                    : 'Off when they have left: they keep their history and lose access.'
              }
              checked={active}
              disabled={isAdminRecord || adminOnly}
              onChange={setActive}
            />
          </div>
        )}
      </section>
    </form>
  );
}
