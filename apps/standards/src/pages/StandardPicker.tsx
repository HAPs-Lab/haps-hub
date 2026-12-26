import { useMemo, useState } from 'react';
import { formatAmount, vialLetter, type Standard } from 'core/data';
import { Button, Pick } from 'core/ui';
import { Check, Droplet, Plus, Search, X } from 'core/ui/icons';
import { mainConcentration, roleOrder } from '../curve';
import { roleTone, type Register } from '../hooks';
import { byNewest, find, firstVial } from '../logic';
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
 * Finds standards in a register of hundreds: a line each, the newest first, the rest by typing.
 * A standard with several vials starts with the first that is not empty; the letters choose
 * another one. What is used up stays out of the way until somebody searches for it.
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
  const { all, hidden } = useMemo(() => {
    const without = new Set(taken.map(keyOf));
    const lines = find(query, from, register.words)
      .filter((s) => !role || s.standard_role === role)
      .sort(byNewest)
      .map((s) => {
        const vials = Array.from({ length: s.vials }, (_, i) => i + 1).filter((v) => !without.has(keyOf({ standardId: s.id, vial: v })));
        return { standard: s, vials, first: vials.find((v) => !s.empty_vials.includes(v)) };
      })
      .filter((l) => l.vials.length > 0);
    const left = lines.filter((l) => l.first !== undefined);
    const usedUp = lines.filter((l) => l.first === undefined);
    return { all: searching ? [...left, ...usedUp] : left, hidden: searching ? 0 : usedUp.length };
  }, [from, query, role, register, searching, taken]);
  const shown = all.slice(0, MOST_SHOWN);

  /** The line itself: takes the standard out again, or puts its first vial in. */
  function toggleLine(id: string, vial: number) {
    if (!one && picked.some((p) => p.standardId === id)) setPicked(picked.filter((p) => p.standardId !== id));
    else toggle({ standardId: id, vial });
  }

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
          {shown.map(({ standard: s, vials, first }) => {
            const chosen = picked.filter((x) => x.standardId === s.id).map((x) => x.vial);
            const strength = mainConcentration(register.contents.get(s.id));
            const tone = roleTone(s.standard_role);
            return (
              <li key={s.id} data-tone={tone} data-on={chosen.length > 0 || undefined}>
                <button type="button" className="sd-find__line" aria-pressed={one ? undefined : chosen.length > 0} onClick={() => toggleLine(s.id, first ?? vials[0] ?? firstVial(s))}>
                  <Vial small tone={tone} empty={first === undefined} />
                  <strong>{s.code}</strong>
                  <span className="sd-find__name">{s.name}</span>
                  <span className="hh-meta">
                    {first === undefined ? 'Empty' : strength ? formatAmount(strength.value, 4) : 'No recipe'}
                    {first !== undefined && strength && <span className="sd-wide"> pg/µL</span>}
                  </span>
                </button>
                {s.vials > 1 && (
                  <span className="sd-find__vials" role="group" aria-label={`Vials of ${s.code}`}>
                    {vials.map((v) => {
                      const empty = s.empty_vials.includes(v);
                      return (
                        <button
                          key={v}
                          type="button"
                          aria-pressed={one ? undefined : chosen.includes(v)}
                          aria-label={`${s.code}${vialLetter(v)}${empty ? ', empty' : ''}`}
                          title={`${s.code}${vialLetter(v)}${empty ? ' (empty)' : ''}`}
                          onClick={() => toggle({ standardId: s.id, vial: v })}
                        >
                          <Vial letter tone={tone} empty={empty}>
                            {vialLetter(v)}
                          </Vial>
                        </button>
                      );
                    })}
                  </span>
                )}
                {!one && <span className="sd-find__tick">{chosen.length > 0 && <Check aria-hidden="true" />}</span>}
              </li>
            );
          })}
        </ul>
        {all.length === 0 && <p className="hh-muted">{searching ? 'Nothing matches.' : 'None with something left.'}</p>}
        {all.length > shown.length && <p className="hh-meta">{all.length - shown.length} more. Type to find them.</p>}
        {hidden > 0 && <p className="hh-meta">{hidden} used up. Type to find {hidden === 1 ? 'it' : 'them'}.</p>}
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
