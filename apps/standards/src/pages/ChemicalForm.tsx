import { useRef, useState, type FormEvent } from 'react';
import type { Chemical } from 'core/data';
import { Button, Notice } from 'core/ui';
import { Check, Plus } from 'core/ui/icons';
import { createChemical, updateChemical } from '../data';
import { isCas, parseAmount, standardError } from '../logic';

/** Add or edit a chemical, inside a pop-up. */
export function ChemicalForm({
  chemical,
  name: startName = '',
  chemicals,
  several,
  onSaved,
}: {
  chemical?: Chemical;
  /** Name typed before opening the form. */
  name?: string;
  chemicals: Chemical[];
  /** Offer to save and go on with another one. */
  several?: boolean;
  onSaved: (saved: Chemical, another: boolean) => void;
}) {
  const [name, setName] = useState(chemical?.name ?? startName);
  const [cas, setCas] = useState(chemical?.cas ?? '');
  const [group, setGroup] = useState(chemical?.compound_class ?? '');
  const [weight, setWeight] = useState(chemical?.molecular_weight_g_mol?.toString() ?? '');
  const [synonyms, setSynonyms] = useState(chemical?.synonyms ?? '');
  const [notes, setNotes] = useState(chemical?.notes ?? '');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const first = useRef<HTMLInputElement>(null);

  const others = chemicals.filter((c) => c.id !== chemical?.id);
  const sameCas = cas.trim() ? others.find((c) => c.cas === cas.trim()) : undefined;
  const classes = [...new Set(chemicals.map((c) => c.compound_class).filter((c): c is string => !!c))].sort();

  async function save(another: boolean) {
    const mw = parseAmount(weight);
    if (!name.trim()) return setError('Enter a name.');
    if (others.some((c) => c.name.trim().toLowerCase() === name.trim().toLowerCase())) return setError('This chemical is already in the list.');
    if (cas.trim() && !isCas(cas.trim())) return setError('This CAS number is not valid. Check its digits.');
    if (mw !== null && !(mw > 0)) return setError('The molecular weight must be a number above zero.');
    const fields = {
      name: name.trim(),
      cas: cas.trim() || null,
      compound_class: group.trim() || null,
      molecular_weight_g_mol: mw,
      synonyms: synonyms.trim() || null,
      notes: notes.trim() || null,
    };
    setBusy(true);
    setError(null);
    try {
      onSaved(chemical ? await updateChemical(chemical, fields) : await createChemical(fields), another);
      if (another) {
        // The next one is often of the same class.
        setDone(fields.name);
        setName('');
        setCas('');
        setWeight('');
        setSynonyms('');
        setNotes('');
        setBusy(false);
        first.current?.focus();
      }
    } catch (err) {
      setError(standardError(err));
      setBusy(false);
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    void save(false);
  }

  return (
      <form className="hh-stack" onSubmit={onSubmit} noValidate>
          <div className="hh-field">
            <label htmlFor="cf-name">Name</label>
            <input id="cf-name" ref={first} autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="sd-pair">
            <div className="hh-field">
              <label htmlFor="cf-cas">CAS number</label>
              <input id="cf-cas" autoComplete="off" value={cas} onChange={(e) => setCas(e.target.value)} />
            </div>
            <div className="hh-field">
              <label htmlFor="cf-weight">Molecular weight (g/mol)</label>
              <input id="cf-weight" inputMode="decimal" autoComplete="off" value={weight} onChange={(e) => setWeight(e.target.value)} />
            </div>
          </div>
          {sameCas && <span className="hh-field__hint">{sameCas.name} has the same CAS number. That is fine for a labelled compound.</span>}
          <div className="sd-pair">
            <div className="hh-field">
              <label htmlFor="cf-class">Class</label>
              <input id="cf-class" list="cf-classes" autoComplete="off" value={group} onChange={(e) => setGroup(e.target.value)} />
              <datalist id="cf-classes">
                {classes.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </div>
            <div className="hh-field">
              <label htmlFor="cf-synonyms">Other names</label>
              <input id="cf-synonyms" autoComplete="off" value={synonyms} onChange={(e) => setSynonyms(e.target.value)} />
            </div>
          </div>
          <div className="hh-field">
            <label htmlFor="cf-notes">Notes</label>
            <textarea id="cf-notes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>
        {error && <Notice kind="error">{error}</Notice>}
        {done && !error && <Notice kind="success">{done} is in the list.</Notice>}
          <div className="hh-row hh-row--end">
            {several && (
              <Button icon={Plus} disabled={busy} onClick={() => void save(true)}>
                Save and add another
              </Button>
            )}
            <Button kind="primary" icon={Check} type="submit" disabled={busy}>
              {busy ? 'Saving…' : 'Save'}
            </Button>
          </div>
      </form>
  );
}
