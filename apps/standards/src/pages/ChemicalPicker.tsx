import { useMemo, useState, type FormEvent } from 'react';
import type { Chemical } from 'core/data';
import { Button, Checkbox, Pick, Switch } from 'core/ui';
import { Plus, Search, X } from 'core/ui/icons';
import type { Register } from '../hooks';
import { lastBottleOf, matches } from '../logic';
import { AmountInput } from './AmountInput';
import { NewChemicals } from './NewChemicals';
import { SolventSelect } from './SolventSelect';

export interface Picked {
  ids: string[];
  /** All of them in one bottle. */
  together: boolean;
  concentration: string;
  volume: string;
  vendor: string;
  solvent: string;
}

/** The first ones ticked are named next to the button; the rest are counted. */
const MOST_NAMED = 8;

/**
 * Tick the chemicals that go in, from the Chemicals list. What is the same for all of them
 * is typed once here, and can be changed for each one afterwards.
 */
export function ChemicalPicker({
  register,
  volume: startVolume,
  taken,
  onChemicalAdded,
  onPicked,
}: {
  register: Register;
  /** Volume of the last bottle, as a start. */
  volume: string;
  /** Chemicals that are in the recipe already. */
  taken: string[];
  onChemicalAdded: (chemical: Chemical) => void;
  onPicked: (picked: Picked) => void;
}) {
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState('');
  const [ids, setIds] = useState<string[]>([]);
  const [together, setTogether] = useState(false);
  const [concentration, setConcentration] = useState('');
  const [volume, setVolume] = useState(startVolume);
  const [vendor, setVendor] = useState('');
  const [solvent, setSolvent] = useState('');
  const [creating, setCreating] = useState(false);

  const all = useMemo(() => register.chemicals.filter((c) => !taken.includes(c.id)), [register, taken]);
  const classes = useMemo(() => [...new Set(all.map((c) => c.compound_class).filter((c): c is string => !!c))].sort(), [all]);
  const shown = all
    .filter((c) => (!group || c.compound_class === group) && (!query.trim() || matches(query, [c.name, c.synonyms, c.cas, c.compound_class])))
    .sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true }));
  const allTicked = shown.length > 0 && shown.every((c) => ids.includes(c.id));

  const asBefore = ids.some((id) => lastBottleOf(id, register.standards)) ? 'As last time' : undefined;

  if (creating) {
    return (
      <NewChemicals
        name={query.trim()}
        chemicals={register.chemicals}
        onSaved={(saved) => {
          saved.forEach(onChemicalAdded);
          setIds([...ids, ...saved.map((c) => c.id)]);
          setQuery('');
          setCreating(false);
        }}
      />
    );
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    // In the order of the list, not of the ticks.
    const order = [...all].sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true })).map((c) => c.id);
    const sorted = order.filter((id) => ids.includes(id));
    if (ids.length) onPicked({ ids: sorted, together: together && ids.length > 1, concentration, volume, vendor, solvent });
  }

  return (
    <form className="hh-stack" onSubmit={onSubmit} noValidate>
      <div className="hh-input">
        <Search aria-hidden="true" />
        <input
          className="hh-control"
          type="search"
          aria-label="Search chemicals"
          placeholder="Name or CAS number"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          // Enter while searching should not add what is ticked so far.
          onKeyDown={(e) => e.key === 'Enter' && e.preventDefault()}
        />
      </div>
      {classes.length > 1 && (
        <div className="hh-row">
          {classes.map((c) => (
            <Pick key={c} on={group === c} onClick={() => setGroup(group === c ? '' : c)}>
              {c}
            </Pick>
          ))}
        </div>
      )}
      <div className="sd-pickbox">
        {shown.length > 1 && (
          <Checkbox
            label={`All ${shown.length}`}
            checked={allTicked}
            mixed={shown.some((c) => ids.includes(c.id))}
            onChange={(on) => {
              const these = shown.map((c) => c.id);
              setIds(on ? [...new Set([...ids, ...these])] : ids.filter((id) => !these.includes(id)));
            }}
          />
        )}
        {shown.map((c) => (
          <Checkbox
            key={c.id}
            label={c.name}
            checked={ids.includes(c.id)}
            onChange={(on) => setIds(on ? [...ids, c.id] : ids.filter((id) => id !== c.id))}
          />
        ))}
        {shown.length === 0 && <p className="hh-muted">{all.length ? 'Not in the list.' : 'The list is empty.'}</p>}
      </div>
      <div className="hh-row">
        <Button small icon={Plus} onClick={() => setCreating(true)}>
          {query.trim() && shown.length === 0 ? `New chemical: ${query.trim()}` : 'New chemicals'}
        </Button>
        {taken.length > 0 && <span className="hh-meta">{taken.length} already in the recipe</span>}
      </div>
      {ids.length > 0 && (
        <>
          <div className="sd-pair">
            <div className="hh-field">
              <label htmlFor="cp-conc">{ids.length > 1 ? 'In each bottle' : 'In the bottle'}</label>
              <AmountInput id="cp-conc" unit="pg/µL" value={concentration} placeholder={asBefore} onChange={setConcentration} />
            </div>
            <div className="hh-field">
              <label htmlFor="cp-volume">{ids.length > 1 && !together ? 'Added of each' : 'Added'}</label>
              <AmountInput id="cp-volume" unit="µL" value={volume} onChange={setVolume} />
            </div>
            <div className="hh-field">
              <label htmlFor="cp-vendor">Vendor</label>
              <input
                id="cp-vendor"
                list="sd-vendors"
                autoComplete="off"
                placeholder={asBefore}
                value={vendor}
                onChange={(e) => setVendor(e.target.value)}
              />
            </div>
            <div className="hh-field">
              <label htmlFor="cp-solvent">Solvent in the bottle</label>
              <SolventSelect id="cp-solvent" register={register} empty={asBefore ?? 'Not known'} value={solvent} onChange={setSolvent} />
            </div>
          </div>
          {ids.length > 1 && <Switch label="All in one bottle" checked={together} onChange={setTogether} />}
        </>
      )}
      <div className="sd-chosen">
        <span className="sd-names">
          {ids.slice(0, MOST_NAMED).map((id) => (
            <button key={id} type="button" title="Take out" onClick={() => setIds(ids.filter((x) => x !== id))}>
              {register.chemicalName(id)} <X aria-hidden="true" />
            </button>
          ))}
          {ids.length > MOST_NAMED && <span>+{ids.length - MOST_NAMED}</span>}
        </span>
        <Button kind="primary" icon={Plus} type="submit" disabled={!ids.length}>
          {ids.length ? `Add ${ids.length}` : 'Add'}
        </Button>
      </div>
    </form>
  );
}
