import { useState } from 'react';
import { vialLetter, type Step } from 'core/data';
import { Dialog } from 'core/ui';
import { Check, Droplet, Search } from 'core/ui/icons';
import { useLab } from './context';
import type { LabStandard } from './data';
import { matches } from './logic';

const MOST_SHOWN = 30;

/** Which vial goes in a step: the one used last, or another one of the register. */
export function VialPicker({ step, onClose, onPicked }: { step: Step | null; onClose: () => void; onPicked: (standardId: string, vial: number) => void }) {
  return (
    <Dialog open={!!step} onClose={onClose} title={step ? `${step.name}: which vial?` : ''} icon={Droplet} tone="pink">
      {step && <Choices key={step.id} step={step} onPicked={onPicked} />}
    </Dialog>
  );
}

function Choices({ step, onPicked }: { step: Step; onPicked: (standardId: string, vial: number) => void }) {
  const { standards, lastVial, vialName } = useLab();
  const [query, setQuery] = useState('');
  const last = lastVial(step.name);
  const searching = !!query.trim();
  const used = (s: LabStandard) => s.empty_vials.length >= s.vials;
  // Same use as the step first; newest first in each.
  const rank = (s: LabStandard) => (s.standard_role === step.role ? 0 : s.standard_role ? 2 : 1);
  const found = standards
    .filter((s) => (searching ? matches(query, s.code, s.name) : !used(s)))
    .sort((a, b) => rank(a) - rank(b) || (b.prepared_on ?? '').localeCompare(a.prepared_on ?? '') || b.code.localeCompare(a.code));
  const shown = found.slice(0, MOST_SHOWN);
  return (
    <div className="hh-stack">
      <div className="hh-input">
        <Search aria-hidden="true" />
        <input className="hh-control" type="search" aria-label="Search standards" placeholder="Code or name" value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>
      {last && !searching && (
        <div className="hh-row">
          <button type="button" className="hh-pick" data-tone="pink" data-autofocus onClick={() => onPicked(last.standard_id, last.vial ?? 1)}>
            <Droplet aria-hidden="true" />
            <span className="hh-text">
              Last: <strong>{vialName(last.standard_id, last.vial)}</strong>
            </span>
          </button>
        </div>
      )}
      <ul className="hh-plain ex-vials" data-tone="pink">
        {shown.map((s) => (
          <li key={s.id}>
            <span>
              <strong>{s.code}</strong>
              <small>{s.name}</small>
            </span>
            {Array.from({ length: s.vials }, (_, i) => i + 1).map((v) => {
              const empty = s.empty_vials.includes(v);
              return (
                <button
                  key={v}
                  type="button"
                  data-empty={empty || undefined}
                  aria-label={`${vialName(s.id, v)}${empty ? ', empty' : ''}`}
                  title={empty ? 'Marked as empty' : undefined}
                  onClick={() => onPicked(s.id, v)}
                >
                  {s.vials > 1 ? vialLetter(v) : <Check aria-hidden="true" />}
                </button>
              );
            })}
          </li>
        ))}
      </ul>
      {!found.length && <p className="hh-muted">{searching ? 'Nothing matches.' : 'No standards yet. They are added in Standards.'}</p>}
      {found.length > shown.length && <p className="hh-meta">{found.length - shown.length} more. Type to find them.</p>}
    </div>
  );
}
