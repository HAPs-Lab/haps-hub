import { useState, type FormEvent } from 'react';
import { useAuth } from 'core/auth';
import { canEdit, updatePerson, type PersonWithDetails, type SiteContact } from 'core/data';
import { Avatar, Button, Dialog, Disclosure, HistoryPanel, Notice, PendingBar, useConfirm } from 'core/ui';
import { History, Trash2, UserPlus, UserRound } from 'core/ui/icons';
import { createContact, createContactPerson, deleteContact, updateContact } from '../data';
import { siteError } from '../logic';

const FOUND = 5;

const plain = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** Choose someone the Hub knows, or add a new person, as contact of a site. */
export function AddContactDialog({
  open,
  onClose,
  ...form
}: {
  open: boolean;
  siteId: string;
  people: PersonWithDetails[];
  /** People who already are contacts now. */
  current: string[];
  onClose: () => void;
  onSaved: () => void;
}) {
  return (
    <Dialog open={open} onClose={onClose} title="Add contact" icon={UserPlus}>
      <AddContact {...form} />
    </Dialog>
  );
}

function AddContact({
  siteId,
  people,
  current,
  onSaved,
}: {
  siteId: string;
  people: PersonWithDetails[];
  current: string[];
  onSaved: () => void;
}) {
  const [name, setName] = useState('');
  const [person, setPerson] = useState<PersonWithDetails | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [affiliation, setAffiliation] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [startedOn, setStartedOn] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const typed = name.trim();
  const found =
    typed && !person
      ? people
          .filter((p) => p.active && !current.includes(p.id) && plain(p.full_name).includes(plain(typed)))
          .sort((a, b) => Number(b.kind === 'site_contact') - Number(a.kind === 'site_contact'))
      : [];

  function choose(p: PersonWithDetails | null) {
    setPerson(p);
    setIsNew(false);
    if (p) setName(p.full_name);
    setError(null);
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!person && !isNew) return setError('Choose a person, or add a new one.');
    setBusy(true);
    setError(null);
    try {
      let who = person;
      if (!who) {
        who = await createContactPerson({
          full_name: typed,
          affiliation: affiliation.trim() || null,
          phone: phone.trim() || null,
          email: email.trim() || null,
        });
        // If the next step fails, trying again must not add the person twice.
        choose(who);
      }
      await createContact(siteId, who.id, { started_on: startedOn || null, ended_on: null, notes: null });
      onSaved();
    } catch (err) {
      setError(siteError(err));
      setBusy(false);
    }
  }

  return (
    <form className="hh-stack" onSubmit={onSubmit} noValidate>
      <div className="hh-field">
        <label htmlFor="ac-name">Name</label>
        <input
          id="ac-name"
          autoComplete="off"
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            setPerson(null);
          }}
        />
      </div>
      {typed && !person && !isNew && (
        <div className="st-found" role="group" aria-label="People found">
          {found.slice(0, FOUND).map((p) => (
            <button key={p.id} type="button" className="hh-button hh-button--plain" onClick={() => choose(p)}>
              <Avatar name={p.full_name} initials={p.initials} size="sm" tone="green" />
              <span>
                {p.full_name}
                {p.affiliation && <span className="hh-meta"> {p.affiliation}</span>}
              </span>
            </button>
          ))}
          {found.length > FOUND && <p className="hh-meta">{found.length - FOUND} more. Keep typing.</p>}
          <Button kind="soft" icon={UserPlus} onClick={() => setIsNew(true)}>
            New person: {typed}
          </Button>
        </div>
      )}
      {isNew && (
        <>
          <div className="hh-field">
            <label htmlFor="ac-affiliation">Organisation</label>
            <input id="ac-affiliation" autoComplete="off" value={affiliation} onChange={(e) => setAffiliation(e.target.value)} />
          </div>
          <div className="hh-field">
            <label htmlFor="ac-phone">Phone</label>
            <input id="ac-phone" type="tel" autoComplete="off" value={phone} onChange={(e) => setPhone(e.target.value)} />
          </div>
          <div className="hh-field">
            <label htmlFor="ac-email">Email</label>
            <input id="ac-email" type="email" autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
        </>
      )}
      {(person || isNew) && (
        <div className="hh-field">
          <label htmlFor="ac-from">Contact since (if known)</label>
          <input id="ac-from" type="date" value={startedOn} onChange={(e) => setStartedOn(e.target.value)} />
        </div>
      )}
      {error && <Notice kind="error">{error}</Notice>}
      <div className="hh-row hh-row--end">
        <Button kind="primary" type="submit" disabled={busy || (!person && !isNew)}>
          {busy ? 'Saving…' : 'Save'}
        </Button>
      </div>
    </form>
  );
}

/** Dates, notes, approval and history of one contact, and the details of the person. */
export function EditContactDialog({
  contact,
  person,
  name,
  onClose,
  onSaved,
}: {
  contact: SiteContact | null;
  person?: PersonWithDetails;
  name: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  return (
    <Dialog open={!!contact} onClose={onClose} title={name} icon={UserRound}>
      {contact && <EditContact key={`${contact.updated_at}|${person?.updated_at}`} contact={contact} person={person} name={name} onSaved={onSaved} />}
    </Dialog>
  );
}

function EditContact({
  contact,
  person,
  name,
  onSaved,
}: {
  contact: SiteContact;
  person?: PersonWithDetails;
  name: string;
  onSaved: () => void;
}) {
  const { access } = useAuth();
  const mayEdit = canEdit(access, 'sites');
  // Only people who are here as site contacts; colleagues are changed in People.
  const [who, setWho] = useState(person);
  const mayCorrect = mayEdit && who?.kind === 'site_contact';
  const [fullName, setFullName] = useState(person?.full_name ?? '');
  const [affiliation, setAffiliation] = useState(person?.affiliation ?? '');
  const [phone, setPhone] = useState(person?.phone ?? '');
  const [email, setEmail] = useState(person?.email ?? '');
  const [startedOn, setStartedOn] = useState(contact.started_on ?? '');
  const [endedOn, setEndedOn] = useState(contact.ended_on ?? '');
  const [notes, setNotes] = useState(contact.notes ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDialog, confirm] = useConfirm();

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await action();
      onSaved();
    } catch (err) {
      setError(siteError(err));
      setBusy(false);
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (startedOn && endedOn && endedOn < startedOn) return setError('The last day is before the first one.');
    if (mayCorrect && !fullName.trim()) return setError('Enter a name.');
    void run(async () => {
      if (mayCorrect) {
        const details = { phone: phone.trim() || null, email: email.trim() || null };
        // Kept, so that trying again after a problem below starts from what is saved.
        setWho(
          await updatePerson(who, {
            full_name: fullName.trim(),
            affiliation: affiliation.trim() || null,
            // The phone of a past contact is not shown, so it is not changed either.
            ...(who.known ? details : {}),
          }),
        );
      }
      await updateContact(contact, { started_on: startedOn || null, ended_on: endedOn || null, notes: notes.trim() || null });
    });
  }

  async function onDelete() {
    const ok = await confirm({
      title: `Remove ${name} from this site?`,
      text: 'Only if they were added by mistake. If they stopped, set the last day instead.',
      action: 'Remove',
      icon: Trash2,
    });
    if (ok) void run(() => deleteContact(contact.id));
  }

  return (
    <>
      {contact.needs_review && (
        <PendingBar app="sites" table="site_contacts" recordId={contact.id} name={name} onDone={onSaved} />
      )}
      <form className="hh-stack" onSubmit={onSubmit} noValidate>
        {mayCorrect && (
          <>
            <div className="hh-field">
              <label htmlFor="ec-name">Name</label>
              <input id="ec-name" autoComplete="off" value={fullName} onChange={(e) => setFullName(e.target.value)} />
            </div>
            <div className="hh-field">
              <label htmlFor="ec-affiliation">Organisation</label>
              <input id="ec-affiliation" autoComplete="off" value={affiliation} onChange={(e) => setAffiliation(e.target.value)} />
            </div>
            {who.known && (
              <div className="st-dates">
                <div className="hh-field">
                  <label htmlFor="ec-phone">Phone</label>
                  <input id="ec-phone" type="tel" autoComplete="off" value={phone} onChange={(e) => setPhone(e.target.value)} />
                </div>
                <div className="hh-field">
                  <label htmlFor="ec-email">Email</label>
                  <input id="ec-email" type="email" autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} />
                </div>
              </div>
            )}
          </>
        )}
        <div className="st-dates">
          <div className="hh-field">
            <label htmlFor="ec-from">From</label>
            <input id="ec-from" type="date" disabled={!mayEdit} value={startedOn} onChange={(e) => setStartedOn(e.target.value)} />
          </div>
          <div className="hh-field">
            <label htmlFor="ec-until">Until</label>
            <input id="ec-until" type="date" disabled={!mayEdit} value={endedOn} onChange={(e) => setEndedOn(e.target.value)} />
          </div>
        </div>
        <div className="hh-field">
          <label htmlFor="ec-notes">Notes</label>
          <textarea id="ec-notes" rows={2} disabled={!mayEdit} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </div>
        {error && <Notice kind="error">{error}</Notice>}
        {mayEdit && (
          <div className="hh-row hh-row--end">
            {access?.is_admin && (
              <Button icon={Trash2} tone="red" disabled={busy} onClick={() => void onDelete()}>
                Remove
              </Button>
            )}
            <Button kind="primary" type="submit" disabled={busy}>
              {busy ? 'Saving…' : 'Save'}
            </Button>
          </div>
        )}
      </form>
      <Disclosure title="History" icon={History} tone="stone">
        <HistoryPanel app="sites" table="site_contacts" recordId={contact.id} onRestored={onSaved} />
      </Disclosure>
      {confirmDialog}
    </>
  );
}
