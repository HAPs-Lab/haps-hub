import { useState, type FormEvent, type KeyboardEvent } from 'react';
import type { Chemical } from 'core/data';
import { Button, IconButton, Notice } from 'core/ui';
import { Check, X } from 'core/ui/icons';
import { createChemicals } from '../data';
import { checkChemical, newKey, standardError, type ChemicalRow } from '../logic';

const emptyRow = (name = ''): ChemicalRow => ({ key: newKey(), name, cas: '', synonyms: '' });

/** Adds one chemical or many, a line each. There is always an empty line at the end. */
export function NewChemicals({
  chemicals,
  name = '',
  onSaved,
}: {
  chemicals: Chemical[];
  /** Name typed before opening the form. */
  name?: string;
  onSaved: (saved: Chemical[]) => void;
}) {
  const [group, setGroup] = useState('');
  const [rows, setRows] = useState<ChemicalRow[]>(() => [emptyRow(name), ...(name ? [emptyRow()] : [])]);
  const [tried, setTried] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const classes = [...new Set(chemicals.map((c) => c.compound_class).filter((c): c is string => !!c))].sort();
  const isEmpty = (r: ChemicalRow) => !(r.name + r.cas + r.synonyms).trim();
  const filled = rows.filter((r) => !isEmpty(r));
  const checks = new Map(rows.map((r) => [r.key, checkChemical(r, rows, chemicals)]));

  function change(key: number, part: Partial<ChemicalRow>) {
    const next = rows.map((r) => (r.key === key ? { ...r, ...part } : r));
    setRows(isEmpty(next.at(-1)!) ? next : [...next, emptyRow()]);
  }

  /** Enter goes down to the next name instead of saving half a list. */
  function onKeyDown(e: KeyboardEvent, i: number) {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    document.getElementById(`nc-name-${rows[i + 1]?.key}`)?.focus();
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setTried(true);
    if (!filled.length) return setError('Enter at least one name.');
    if (filled.some((r) => checks.get(r.key)!.stop)) return setError('Correct the lines marked in red first.');
    setBusy(true);
    setError(null);
    try {
      onSaved(
        await createChemicals(
          filled.map((r) => ({
            name: r.name.trim(),
            cas: r.cas.trim() || null,
            synonyms: r.synonyms.trim() || null,
            compound_class: group.trim() || null,
            molecular_weight_g_mol: null,
            notes: null,
          })),
        ),
      );
    } catch (err) {
      setError(standardError(err));
      setBusy(false);
    }
  }

  return (
    <form className="hh-stack" onSubmit={(e) => void onSubmit(e)} noValidate>
      <div className="sd-new">
        <div className="sd-new__row sd-new__head" aria-hidden="true">
          <span>Name</span>
          <span>CAS number</span>
          <span>Other names</span>
        </div>
        {rows.map((r, i) => {
          const { stop, hint } = checks.get(r.key)!;
          // Half a CAS number is not a mistake yet.
          const wrong = stop && (tried || !stop.startsWith('This CAS')) ? stop : undefined;
          const about = r.name.trim() || `line ${i + 1}`;
          return (
            <div key={r.key} className="sd-new__row" role="group" aria-label={about} data-wrong={wrong ? true : undefined}>
              <input
                id={`nc-name-${r.key}`}
                className="hh-control"
                autoComplete="off"
                aria-label={`Name, ${about}`}
                placeholder={i === 0 ? 'PCB 28' : 'Another one'}
                value={r.name}
                onChange={(e) => change(r.key, { name: e.target.value })}
                onKeyDown={(e) => onKeyDown(e, i)}
              />
              <input
                className="hh-control"
                autoComplete="off"
                aria-label={`CAS number, ${about}`}
                placeholder="CAS"
                value={r.cas}
                onChange={(e) => change(r.key, { cas: e.target.value })}
                onKeyDown={(e) => onKeyDown(e, i)}
              />
              <input
                className="hh-control"
                autoComplete="off"
                aria-label={`Other names, ${about}`}
                placeholder="Other names"
                value={r.synonyms}
                onChange={(e) => change(r.key, { synonyms: e.target.value })}
                onKeyDown={(e) => onKeyDown(e, i)}
              />
              {i < rows.length - 1 ? (
                <IconButton small icon={X} label={`Take out ${about}`} className="hh-button--bare" onClick={() => setRows(rows.filter((x) => x.key !== r.key))} />
              ) : (
                <span />
              )}
              {(wrong || hint) && <p className="sd-new__hint">{wrong ?? hint}</p>}
            </div>
          );
        })}
      </div>
      <div className="hh-field">
        <label htmlFor="nc-class">Class{filled.length > 1 ? ', for all of these' : ''}</label>
        <input id="nc-class" list="nc-classes" autoComplete="off" placeholder="PCB" value={group} onChange={(e) => setGroup(e.target.value)} />
        <datalist id="nc-classes">
          {classes.map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>
        <span className="hh-field__hint">Molecular weight and notes can be added on each one’s page.</span>
      </div>
      {error && <Notice kind="error">{error}</Notice>}
      <div className="hh-row hh-row--end">
        <Button kind="primary" icon={Check} type="submit" disabled={busy}>
          {busy ? 'Saving…' : filled.length > 1 ? `Save ${filled.length}` : 'Save'}
        </Button>
      </div>
    </form>
  );
}
