import { useState, type FormEvent } from 'react';
import type { Chemical } from 'core/data';
import { Button, Notice } from 'core/ui';
import { Check } from 'core/ui/icons';
import { updateChemical } from '../data';
import { isCas, parseAmount, standardError } from '../logic';

/** Edit a chemical, inside a pop-up. New ones are added with NewChemicals. */
export function ChemicalForm({ chemical, chemicals, onSaved }: { chemical: Chemical; chemicals: Chemical[]; onSaved: () => void }) {
  const [name, setName] = useState(chemical.name);
  const [cas, setCas] = useState(chemical.cas ?? '');
  const [group, setGroup] = useState(chemical.compound_class ?? '');
  const [weight, setWeight] = useState(chemical.molecular_weight_g_mol?.toString() ?? '');
  const [synonyms, setSynonyms] = useState(chemical.synonyms ?? '');
  const [notes, setNotes] = useState(chemical.notes ?? '');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const others = chemicals.filter((c) => c.id !== chemical.id);
  const sameCas = cas.trim() ? others.find((c) => c.cas === cas.trim()) : undefined;
  const classes = [...new Set(chemicals.map((c) => c.compound_class).filter((c): c is string => !!c))].sort();

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const mw = parseAmount(weight);
    if (!name.trim()) return setError('Enter a name.');
    if (others.some((c) => c.name.trim().toLowerCase() === name.trim().toLowerCase())) return setError('This chemical is already in the list.');
    if (cas.trim() && !isCas(cas.trim())) return setError('This CAS number is not valid. Check its digits.');
    if (mw !== null && !(mw > 0)) return setError('The molecular weight must be a number above zero.');
    setBusy(true);
    setError(null);
    try {
      await updateChemical(chemical, {
        name: name.trim(),
        cas: cas.trim() || null,
        compound_class: group.trim() || null,
        molecular_weight_g_mol: mw,
        synonyms: synonyms.trim() || null,
        notes: notes.trim() || null,
      });
      onSaved();
    } catch (err) {
      setError(standardError(err));
      setBusy(false);
    }
  }

  return (
    <form className="hh-stack" onSubmit={(e) => void onSubmit(e)} noValidate>
      <div className="hh-field">
        <label htmlFor="cf-name">Name</label>
        <input id="cf-name" autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} />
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
      <div className="hh-row hh-row--end">
        <Button kind="primary" icon={Check} type="submit" disabled={busy}>
          {busy ? 'Saving…' : 'Save'}
        </Button>
      </div>
    </form>
  );
}
