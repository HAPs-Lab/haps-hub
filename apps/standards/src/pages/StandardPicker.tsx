import { useMemo, useState } from 'react';
import { formatAmount, vialCode, type Standard } from 'core/data';
import { Button, Pick } from 'core/ui';
import { Check, Droplet, Plus, Search, X } from 'core/ui/icons';
import { mainConcentration, roleOrder } from '../curve';
import { roleTone, type Register } from '../hooks';
import { byNewest, matches } from '../logic';
import { Vial } from '../parts';

export interface PickedVial {
  standardId: string;
  vial: number;
}

const keyOf = (p: PickedVial) => `${p.standardId}:${p.vial}`;
/** More than this is found faster by typing. */
const MOST_SHOWN = 30;

/** Typing right away is handy with a keyboard; on a phone it would cover the list. */
const hasKeyboard = () => window.matchMedia('(pointer: fine)').matches;

/**
 * Finds standards in a register of hundreds: the newest first, the rest by typing. Vials that
 * are empty stay out of the way until somebody searches for them.
 */
export function StandardPicker({
  register,
  from,
  taken = [],
  one,
  startRole = '',
  onPicked,
}: {
  register: Register;
  /** The standards to choose from. */
  from: Standard[];
  /** Vials that are in already. */
  taken?: PickedVial[];
  /** Choose a single one, with one click. */
  one?: boolean;
  /** Shows this use first. */
  startRole?: string;
  onPicked: (picked: PickedVial[]) => void;
}) {
  const [query, setQuery] = useState('');
  const [role, setRole] = useState(startRole);
  const [picked, setPicked] = useState<PickedVial[]>([]);
  const searching = !!query.trim();

  const roles = useMemo(
    () => register.roles.filter((r) => from.some((s) => s.standard_role === r.code)).sort((a, b) => roleOrder(a.code) - roleOrder(b.code)),
    [register, from],
  );
  const found = useMemo(() => {
    const without = new Set(taken.map(keyOf));
    const vials = [...from]
      .sort(byNewest)
      .filter((s) => (!role || s.standard_role === role) && (!searching || matches(query, register.words(s))))
      .flatMap((s) => Array.from({ length: s.vials }, (_, i) => ({ standard: s, vial: i + 1, empty: s.empty_vials.includes(i + 1) })))
      .filter((v) => !without.has(keyOf({ standardId: v.standard.id, vial: v.vial })));
    const left = vials.filter((v) => !v.empty);
    return { left, empty: vials.filter((v) => v.empty) };
  }, [from, query, role, register, searching, taken]);
  const all = searching ? [...found.left, ...found.empty] : found.left;
  const shown = all.slice(0, MOST_SHOWN);

  function toggle(p: PickedVial) {
    if (one) return onPicked([p]);
    setPicked(picked.some((x) => keyOf(x) === keyOf(p)) ? picked.filter((x) => keyOf(x) !== keyOf(p)) : [...picked, p]);
  }

  return (
    <div className="hh-stack">
      <div className="hh-input">
        <Search aria-hidden="true" />
        <input
          className="hh-control"
          type="search"
          aria-label="Search standards"
          placeholder="Code, name or chemical"
          data-autofocus={hasKeyboard() || undefined}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>
      {roles.length > 1 && (
        <div className="sd-picks" role="group" aria-label="Use">
          {roles.map((r) => (
            <Pick key={r.code} icon={Droplet} tone={roleTone(r.code)} on={role === r.code} onClick={() => setRole(role === r.code ? '' : r.code)}>
              {r.label}
            </Pick>
          ))}
        </div>
      )}
      <div className="sd-find">
        <ul className="hh-plain" aria-label="Standards">
          {shown.map(({ standard: s, vial, empty }) => {
            const p = { standardId: s.id, vial };
            const on = picked.some((x) => keyOf(x) === keyOf(p));
            const strength = mainConcentration(register.contents.get(s.id));
            return (
              <li key={keyOf(p)}>
                <button type="button" aria-pressed={one ? undefined : on} data-tone={roleTone(s.standard_role)} onClick={() => toggle(p)}>
                  <Vial small tone={roleTone(s.standard_role)} empty={empty} />
                  <strong>{vialCode(s, vial)}</strong>
                  <span className="sd-find__name">{s.name}</span>
                  <span className="hh-meta">
                    {empty ? 'Empty' : strength ? formatAmount(strength.value, 4) : 'No recipe'}
                    {!empty && strength && <span className="sd-wide"> pg/µL</span>}
                  </span>
                  {!one && <span className="sd-find__tick">{on && <Check aria-hidden="true" />}</span>}
                </button>
              </li>
            );
          })}
        </ul>
        {all.length === 0 && <p className="hh-muted">{searching ? 'Nothing matches.' : 'None with something left.'}</p>}
        {all.length > shown.length && <p className="hh-meta">{all.length - shown.length} more. Type to find them.</p>}
        {!searching && found.empty.length > 0 && <p className="hh-meta">Empty vials show when you search.</p>}
      </div>
      {!one && (
        <div className="sd-chosen">
          <span className="sd-names">
            {picked.map((p) => (
              <button key={keyOf(p)} type="button" title="Take out" onClick={() => toggle(p)}>
                {register.codeOf(p.standardId, p.vial)} <X aria-hidden="true" />
              </button>
            ))}
          </span>
          <Button kind="primary" icon={Plus} disabled={!picked.length} onClick={() => onPicked(picked)}>
            {picked.length ? `Add ${picked.length}` : 'Add'}
          </Button>
        </div>
      )}
    </div>
  );
}
